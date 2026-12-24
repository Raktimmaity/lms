import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { batchCategoryFilter } from '../utils/batchAccess.js'
import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import Homework, { homeworkDetails, homeworkForBatches, publicHomework } from '../models/Homework.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonPlan from '../models/LessonPlan.js'
import Student from '../models/Student.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { testQuestions, testScore } from '../utils/classTest.js'
import { lessonClock } from '../utils/lessonSchedule.js'
import { discardHomeworkFile, parseHomeworkFile, readHomeworkFile, sendHomeworkFile, storeHomeworkFile, validateHomeworkFile } from '../utils/homeworkStorage.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { practiceQuestion } from '../utils/practice.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
import { classStudentIds } from '../utils/studentWorkspace.js'
import { name, objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const assignmentPageQuery = pageQuery.extend({ kind: z.enum(['homework', 'class-test']).optional() })
const homeworkQuery = assignmentPageQuery.extend({
  batchId: objectId.optional(), lessonPlanId: objectId.optional(),
  className: z.string().trim().min(1).max(80).optional(),
})
const assignmentType = (kind) => kind ? { type: kind === 'class-test' ? 'class-test' : { $ne: 'class-test' } } : {}
const maxAttachments = 5
const multipart = multer({
  defParamCharset: 'utf8',
  limits: { files: maxAttachments, fileSize: 8 * 1024 * 1024, fields: 6, fieldSize: 24000, parts: 12, fieldNestingDepth: 0 },
}).array('attachments', maxAttachments)
const remarksSchema = z.strictObject({
  remarks: z.string().trim().min(1, 'Enter your remarks.').max(3000),
  gradePercent: z.number().min(0).max(100).nullable().optional(),
})
const detailsSchema = z.strictObject({
  title: name,
  instructions: z.string().trim().min(1, 'Enter the homework instructions.').max(5000),
  dueDate: z.union([z.iso.date(), z.literal('')]).optional(),
})
const fileSchema = detailsSchema.extend({ batchId: objectId, lessonPlanId: objectId, type: z.literal('file').default('file') })
const practiceSchema = fileSchema.extend({
  type: z.literal('practice'),
  instructions: z.string().trim().max(5000).optional(),
  questions: z.array(practiceQuestion).min(1).max(20),
})
const testStart = z.iso.datetime().transform((value) => new Date(value))
const classTestSchema = practiceSchema.omit({ batchId: true, lessonPlanId: true, dueDate: true }).extend({
  type: z.literal('class-test'),
  className: z.string().trim().min(1).max(80),
  chapter: z.string().trim().max(120).optional(),
  topic: z.string().trim().max(120).optional(),
  startsAt: testStart,
  durationMinutes: z.number().int().min(1).max(360),
  questions: testQuestions,
})
const editSchema = detailsSchema.partial().extend({
  instructions: z.string().trim().max(5000).optional(),
  startsAt: testStart.optional(),
  removeAttachmentIds: z.array(objectId).max(maxAttachments).default([]),
})

function readAssignment(req, res, next) {
  if (!req.is('multipart/form-data')) return next()
  multipart(req, res, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'Each PDF must be 8 MB or smaller.'))
    next(new ApiError(400, 'Upload up to five PDF files using the homework form.'))
  })
}

async function withAttachments(files, save) {
  const parsed = (files ?? []).map(({ buffer, mimetype, originalname }) =>
    parseHomeworkFile({ buffer, contentType: mimetype, originalName: originalname }, { pdfOnly: true }))
  const uploads = await Promise.allSettled(parsed.map(storeHomeworkFile))
  const uploaded = uploads.filter((result) => result.status === 'fulfilled').map(({ value }) => value)
  const failed = uploads.find((result) => result.status === 'rejected')
  try {
    if (failed) throw failed.reason
    return await save(uploaded)
  } catch (error) {
    await Promise.all(uploaded.map(discardHomeworkFile))
    throw error
  }
}

function validateDueDate(date) {
  if (date && date < lessonClock().date) throw new ApiError(400, 'Choose today or a future due date.')
}

async function findLesson(organizationId, batchId, lessonPlanId, session = null) {
  if (!(await Batch.exists({ _id: batchId, organizationId, status: 'ACTIVE' }).session(session))) {
    throw new ApiError(404, 'Select an active class in this organization.')
  }
  const lesson = await LessonPlan.findOne({ _id: lessonPlanId, organizationId, batchId }).session(session)
  if (!lesson) throw new ApiError(404, 'Choose a lesson plan from the selected class.')
  return lesson
}

router.get('/homework/classes', async (req, res) => {
  const { kind, ...page } = parse(assignmentPageQuery, req.query)
  const organizationId = req.organizationId
  const results = await paginate(Batch, { organizationId, batchType: { $ne: 'private' } }, page, 'name className type batchType status')
  const counts = results.items.length ? await Homework.aggregate([
    { $match: { organizationId, ...homeworkForBatches(results.items.map(({ _id }) => _id)), deletedAt: null, ...assignmentType(kind) } },
    { $project: { targets: { $ifNull: ['$testBatchIds', ['$batchId']] } } },
    { $unwind: '$targets' },
    { $group: { _id: '$targets', count: { $sum: 1 } } },
  ]) : []
  const byClass = new Map(counts.map(({ _id, count }) => [String(_id), count]))
  res.json(new ApiResponse('Homework classes retrieved', {
    ...results, items: results.items.map((batch) => ({
      ...batch, activeHomework: byClass.get(String(batch._id)) ?? 0,
    })),
  }))
})

router.get('/homework/lessons', async (req, res) => {
  const { organizationId } = req
  const ids = parse(z.array(objectId).min(1), String(req.query.batchIds ?? '').split(','))
  const batches = await Batch.find({
    organizationId, _id: { $in: ids }, status: 'ACTIVE', batchType: { $ne: 'private' },
  }).distinct('_id')
  const lessons = await LessonPlan.find({ organizationId, batchId: { $in: batches } })
    .select('batchId title date startTime chapter topic questions')
    .sort({ date: -1, startTime: -1, _id: 1 }).lean()
  res.json(new ApiResponse('Class lessons retrieved', lessons))
})

router.get('/homework', async (req, res) => {
  const { batchId, className, lessonPlanId, kind, ...page } = parse(homeworkQuery, req.query)
  const organizationId = req.organizationId
  const targets = kind === 'class-test' && className
    ? await Batch.distinct('_id', { organizationId, className, ...batchCategoryFilter('regular') })
    : batchId ? [batchId] : null
  const results = await paginate(Homework, {
    organizationId,
    deletedAt: null,
    ...assignmentType(kind),
    ...(targets && homeworkForBatches(targets)),
    ...(lessonPlanId && { lessonPlanId }),
  }, page, homeworkDetails)
  const [counts] = await Promise.all([
    results.items.length ? HomeworkSubmission.aggregate([
      { $match: { organizationId, homeworkId: { $in: results.items.map(({ _id }) => _id) } } },
      { $group: { _id: '$homeworkId', count: { $sum: 1 } } },
    ]) : [],
    Homework.populate(results.items, { path: 'batchId', match: { organizationId }, select: 'name' }),
  ])
  const byHomework = new Map(counts.map(({ _id, count }) => [String(_id), count]))
  res.json(new ApiResponse('Homework retrieved', {
    ...results,
    items: results.items.map((item) => ({ ...publicHomework(item), submissionCount: byHomework.get(String(item._id)) ?? 0 })),
  }))
})

async function assignmentStudents(assignment, session = null) {
  const { organizationId, batchId, testBatchIds } = assignment
  if (!testBatchIds?.length) return classStudentIds(organizationId, batchId, session)
  const batches = await Batch.distinct('_id', {
    organizationId, _id: { $in: testBatchIds }, status: 'ACTIVE', ...batchCategoryFilter('regular'),
  }).session(session)
  const enrolled = await Enrollment.distinct('studentId', {
    organizationId, batchId: { $in: batches }, billingEndedBefore: null,
  }).session(session)
  return Student.distinct('_id', {
    organizationId, _id: { $in: enrolled }, status: 'ACTIVE', userId: { $ne: null },
  }).session(session)
}

router.post('/homework', readAssignment, async (req, res) => {
  const classTest = req.body?.type === 'class-test'
  const practice = req.body?.type === 'practice'
  const { batchId, className, lessonPlanId, ...details } = parse(classTest ? classTestSchema : practice ? practiceSchema : fileSchema, req.body)
  if ((classTest || practice) && req.files?.length) throw new ApiError(400, 'Tests use questions instead of attachments.')
  validateDueDate(details.dueDate)
  if (req.files?.length) await findLesson(req.organizationId, batchId, lessonPlanId)
  const homework = await withAttachments(req.files, (attachments) => transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    validateDueDate(details.dueDate)
    let lessonDetails
    if (classTest) {
      if (details.startsAt.getTime() <= Date.now()) throw new ApiError(400, 'Choose a future test start time.')
      const testBatchIds = await Batch.distinct('_id', {
        organizationId, status: 'ACTIVE', className, ...batchCategoryFilter('regular'),
      }).session(session)
      if (!testBatchIds.length) throw new ApiError(404, 'Select an active class in this organization.')
      lessonDetails = { batchId: testBatchIds[0], testBatchIds, testClassName: className }
    } else {
      const lesson = await findLesson(organizationId, batchId, lessonPlanId, session)
      lessonDetails = { lessonTitle: lesson.title, chapter: lesson.chapter, topic: lesson.topic }
    }

    const [created] = await Homework.create([{
      ...details, dueDate: details.dueDate || undefined, attachments,
      organizationId, batchId, lessonPlanId, createdBy: req.user._id,
      ...lessonDetails,
    }], { session })
    await recordStudentNotification({
      organizationId, ...(classTest ? { studentIds: await assignmentStudents(created, session) } : { batchId }),
      title: classTest ? 'Class test published' : practice ? 'Practice assignment published' : 'Homework published',
      detail: created.title, view: classTest ? 'home' : 'homework',
    }, session)
    return created
  }))
  res.status(201).json(new ApiResponse('Homework published', publicHomework(homework)))
})

async function findHomework(req, session = null) {
  const homework = await Homework.findOne({
    _id: parse(objectId, req.params.id), organizationId: req.organizationId, deletedAt: null,
  }).session(session)
  if (!homework) throw new ApiError(404, 'Homework not found.')
  return homework
}

router.patch('/homework/:id', readAssignment, async (req, res) => {
  const body = { ...req.body }
  if (typeof body.removeAttachmentIds === 'string') {
    try {
      body.removeAttachmentIds = JSON.parse(body.removeAttachmentIds)
    } catch {
      throw new ApiError(400, 'Invalid attachment selection.')
    }
  }
  const { removeAttachmentIds, ...changes } = parse(editSchema, body)
  const selected = new Set(removeAttachmentIds.map((id) => id.toLowerCase()))

  function checkChanges(homework, uploadCount) {
    if (changes.startsAt) {
      if (homework.type !== 'class-test') throw new ApiError(400, 'Only class tests have a scheduled start.')
      if (changes.startsAt.getTime() !== homework.startsAt.getTime()) {
        const now = Date.now()
        if (homework.startsAt.getTime() <= now) throw new ApiError(409, 'Reschedule the test before it starts.')
        if (changes.startsAt.getTime() <= now) throw new ApiError(400, 'Choose a future test start time.')
      }
    }
    if (homework.type !== 'file' && uploadCount) throw new ApiError(400, 'Tests use questions instead of attachments.')
    const retained = homework.attachments.filter(({ _id }) => !selected.has(String(_id)))
    if (retained.length + uploadCount > maxAttachments) throw new ApiError(409, 'Keep up to five PDF attachments per homework.')
    if (changes.dueDate !== homework.dueDate) validateDueDate(changes.dueDate)
    return retained
  }

  checkChanges(await findHomework(req), req.files?.length ?? 0)
  const { homework, removed } = await withAttachments(req.files, (uploaded) => transaction(async (session) => {
    await lockWorkspace(req.organizationId, req.user._id, session)
    const current = await findHomework(req, session)
    const retained = checkChanges(current, uploaded.length)
    const rescheduled = changes.startsAt && changes.startsAt.getTime() !== current.startsAt?.getTime()
    const dueDateChanged = changes.dueDate && changes.dueDate !== current.dueDate
    const removed = current.attachments.filter(({ _id }) => selected.has(String(_id)))
    current.set(changes)
    if (changes.dueDate === '') current.dueDate = undefined
    current.attachments = [...retained, ...uploaded]
    await current.save({ session })
    if (rescheduled || dueDateChanged) await recordStudentNotification({
      organizationId: current.organizationId,
      ...(rescheduled ? { studentIds: await assignmentStudents(current, session) } : { batchId: current.batchId }),
      title: rescheduled ? 'Class test rescheduled' : 'Homework due date updated',
      detail: current.title, view: rescheduled ? 'home' : 'homework',
    }, session)
    if (uploaded.length) await recordStudentNotification({
      organizationId: current.organizationId, batchId: current.batchId,
      title: 'Homework material added', detail: current.title, view: 'homework',
    }, session)
    return { homework: current, removed }
  }))
  await Promise.all(removed.map(discardHomeworkFile))
  res.json(new ApiResponse('Homework updated', publicHomework(homework)))
})

router.delete('/homework/:id', async (req, res) => {
  await transaction(async (session) => {
    await lockWorkspace(req.organizationId, req.user._id, session)
    const homework = await findHomework(req, session)
    homework.deletedAt = new Date()
    await homework.save({ session })
  })
  res.json(new ApiResponse('Homework deleted'))
})

router.post('/homework/:id/attachments', readHomeworkFile, async (req, res) => {
  const homework = await findHomework(req)
  if (homework.type !== 'file') throw new ApiError(400, 'Tests use questions instead of attachments.')
  const full = () => new ApiError(409, 'This homework already has five attachments.')
  if (homework.attachments.length >= maxAttachments) throw full()
  const file = await storeHomeworkFile(validateHomeworkFile(req, { pdfOnly: true }))
  let saved
  try {
    saved = await transaction(async (session) => {
      await lockWorkspace(req.organizationId, req.user._id, session)
      const current = await findHomework(req, session)
      if (current.attachments.length >= maxAttachments) throw full()
      current.attachments.push(file)
      await current.save({ session })
      await recordStudentNotification({
        organizationId: current.organizationId, batchId: current.batchId,
        title: 'Homework material added', detail: current.title, view: 'homework',
      }, session)
      return current.attachments.at(-1)
    })
  } catch (error) {
    await discardHomeworkFile(file)
    throw error
  }
  res.status(201).json(new ApiResponse('PDF attached', homeworkFileDetails(saved)))
})

router.get('/homework/:id/attachments/:attachmentId', async (req, res) => {
  const homework = await findHomework(req)
  const file = homework.attachments.id(parse(objectId, req.params.attachmentId))
  if (!file) throw new ApiError(404, 'Attachment not found.')
  await sendHomeworkFile(res, file)
})

router.get('/homework/:id/submissions', async (req, res) => {
  const homework = await findHomework(req)
  const organizationId = req.organizationId
  const { page, limit } = parse(pageQuery, req.query)
  const scope = { organizationId, homeworkId: homework._id }
  const [submittedIds, eligibleIds] = await Promise.all([
    HomeworkSubmission.distinct('studentId', scope),
    assignmentStudents(homework),
  ])
  const submittedTotal = submittedIds.length
  const offset = (page - 1) * limit
  const submittedLimit = Math.min(limit, Math.max(0, submittedTotal - offset))
  const pendingLimit = limit - submittedLimit
  const pendingScope = {
    organizationId, _id: { $in: eligibleIds, $nin: submittedIds }, status: { $nin: ['BLOCKED', 'DELETED'] },
  }
  const [submitted, pending, pendingTotal] = await Promise.all([
    submittedLimit ? HomeworkSubmission.find({ ...scope, studentId: { $in: submittedIds } })
      .select('studentId file remarks gradePercent reviewedAt createdAt autoSubmitted result.score result.total result.pendingGrading').sort({ createdAt: -1, _id: -1 })
      .skip(offset).limit(submittedLimit).lean() : [],
    pendingLimit && eligibleIds.length ? Student.find(pendingScope).select('name').sort({ nameKey: 1, _id: 1 })
      .skip(Math.max(0, offset - submittedTotal)).limit(pendingLimit).lean() : [],
    eligibleIds.length ? Student.countDocuments(pendingScope) : 0,
  ])
  await HomeworkSubmission.populate(submitted, { path: 'studentId', match: { organizationId }, select: 'name' })
  res.json(new ApiResponse('Submissions retrieved', {
    page, limit, total: submittedTotal + pendingTotal, submittedTotal,
    items: [
      ...submitted.map(({ file, ...item }) => ({ ...item, file: homeworkFileDetails(file) })),
      ...pending.map((student) => ({ _id: student._id, studentId: student, file: null })),
    ],
  }))
})

router.get('/homework/:id/submissions/:submissionId/file', async (req, res) => {
  const homework = await findHomework(req)
  const submission = await HomeworkSubmission.findOne({
    _id: parse(objectId, req.params.submissionId), homeworkId: homework._id, organizationId: req.organizationId,
  })
  if (!submission?.file) throw new ApiError(404, 'Submission file not found.')
  await sendHomeworkFile(res, submission.file)
})

async function findTestResult(req, session = null) {
  const homework = await findHomework(req, session)
  if (homework.type !== 'class-test') throw new ApiError(404, 'Class test not found.')
  const submission = await HomeworkSubmission.findOne({
    _id: parse(objectId, req.params.submissionId), homeworkId: homework._id, organizationId: req.organizationId,
  }).session(session)
  if (!submission?.result) throw new ApiError(404, 'Test submission not found.')
  return { homework, submission }
}

router.get('/homework/:id/submissions/:submissionId/grade', async (req, res) => {
  const { homework, submission } = await findTestResult(req)
  const written = new Set(homework.questions.filter(({ type }) => type === 'short' || type === 'long').map(({ _id }) => String(_id)))
  // Keep the shared passage available even if the first question was skipped or auto-graded.
  let section
  const prompts = new Map(homework.questions.map(({ _id, prompt, answer, sectionTitle, sectionInstructions }) => {
    if (sectionTitle) section = { title: sectionTitle, instructions: sectionInstructions }
    return [String(_id), { prompt, modelAnswer: answer, section }]
  }))
  let previousSection
  const items = submission.result.review.filter(({ questionId, answer }) => written.has(questionId) && answer !== null)
    .map(({ questionId, answer, points, earned }) => {
      const { prompt, modelAnswer, section } = prompts.get(questionId)
      const heading = section !== previousSection ? section : undefined
      previousSection = section
      return { questionId, prompt, modelAnswer, heading, answer, points, earned }
    })
  res.json(new ApiResponse('Written answers retrieved', items))
})

router.patch('/homework/:id/submissions/:submissionId/grade', async (req, res) => {
  const schema = z.strictObject({
    marks: z.record(objectId, z.number().int().min(0).max(100))
      .refine((marks) => Object.keys(marks).length > 0 && Object.keys(marks).length <= 100),
  })
  const { marks } = parse(schema, req.body)
  const result = await transaction(async (session) => {
    await lockWorkspace(req.organizationId, req.user._id, session)
    const { homework, submission } = await findTestResult(req, session)
    const written = new Set(homework.questions.filter(({ type }) => type === 'short' || type === 'long').map(({ _id }) => String(_id)))
    for (const [id, earned] of Object.entries(marks)) {
      const item = submission.result.review.find(({ questionId }) => questionId === id)
      if (!item || !written.has(id) || item.answer === null || earned > item.points) {
        throw new ApiError(400, 'Enter marks within the points available for each written answer.')
      }
      item.earned = earned
      item.correct = earned === item.points
    }
    const score = testScore(submission.result.review)
    submission.result.set(score)
    await submission.save({ session })
    await recordStudentNotification({
      organizationId: homework.organizationId, batchId: homework.batchId, studentId: submission.studentId,
      title: 'Class test marks updated', detail: homework.title, view: 'scores',
    }, session)
    return score
  })
  res.json(new ApiResponse('Marks saved', result))
})

async function reviewSubmission(req, changes) {
  const homeworkId = parse(objectId, req.params.id)
  const submissionId = parse(objectId, req.params.submissionId)
  return transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const homework = await findHomework(req, session)
    if (changes.gradePercent !== undefined && homework.type !== 'file') throw new ApiError(400, 'Only file assignments accept a percentage.')
    const updated = await HomeworkSubmission.findOneAndUpdate(
      { _id: submissionId, homeworkId, organizationId },
      { $set: { ...changes, reviewedAt: new Date(), reviewedBy: req.user._id } },
      { session, returnDocument: 'after' },
    ).select('studentId remarks gradePercent reviewedAt')
    if (!updated) throw new ApiError(404, 'Submission not found.')
    await recordStudentNotification({
      organizationId, batchId: homework.batchId, studentId: updated.studentId, title: 'Homework reviewed',
      detail: homework.title, view: 'submissions',
    }, session)
    return updated
  })
}

router.patch('/homework/:id/submissions/:submissionId/checked', async (req, res) => {
  const submission = await reviewSubmission(req, {})
  res.json(new ApiResponse('Submission marked as checked', submission))
})

router.patch('/homework/:id/submissions/:submissionId/remarks', async (req, res) => {
  const remarks = parse(remarksSchema, req.body)
  const submission = await reviewSubmission(req, remarks)
  res.json(new ApiResponse('Remarks saved', submission))
})

export default router
