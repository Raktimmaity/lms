import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import Homework, { homeworkDetails, publicHomework } from '../models/Homework.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonPlan from '../models/LessonPlan.js'
import Student from '../models/Student.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lessonClock } from '../utils/lessonSchedule.js'
import { discardHomeworkFile, parseHomeworkFile, readHomeworkFile, sendHomeworkFile, storeHomeworkFile, validateHomeworkFile } from '../utils/homeworkStorage.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { practiceQuestion } from '../utils/practice.js'
import { classStudentIds } from '../utils/studentWorkspace.js'
import { name, objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const homeworkQuery = pageQuery.extend({ batchId: objectId.optional(), lessonPlanId: objectId.optional() })
const maxAttachments = 5
const multipart = multer({
  defParamCharset: 'utf8',
  limits: { files: maxAttachments, fileSize: 8 * 1024 * 1024, fields: 6, fieldSize: 24000, parts: 12, fieldNestingDepth: 0 },
}).array('attachments', maxAttachments)
const remarksSchema = z.strictObject({ remarks: z.string().trim().min(1, 'Enter your remarks.').max(3000) })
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
const editSchema = detailsSchema.partial().extend({
  instructions: z.string().trim().max(5000).optional(),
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
  const page = parse(pageQuery, req.query)
  const organizationId = req.organizationId
  const results = await paginate(Batch, { organizationId }, page, 'name status')
  const counts = results.items.length ? await Homework.aggregate([
    { $match: { organizationId, batchId: { $in: results.items.map(({ _id }) => _id) }, deletedAt: null } },
    { $group: { _id: '$batchId', count: { $sum: 1 } } },
  ]) : []
  const byClass = new Map(counts.map(({ _id, count }) => [String(_id), count]))
  res.json(new ApiResponse('Homework classes retrieved', {
    ...results, items: results.items.map((batch) => ({ ...batch, activeHomework: byClass.get(String(batch._id)) ?? 0 })),
  }))
})

router.get('/homework', async (req, res) => {
  const { batchId, lessonPlanId, ...page } = parse(homeworkQuery, req.query)
  const organizationId = req.organizationId
  const results = await paginate(Homework, {
    organizationId,
    deletedAt: null,
    ...(batchId && { batchId }),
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

router.post('/homework', readAssignment, async (req, res) => {
  const practice = req.body?.type === 'practice'
  const { batchId, lessonPlanId, ...details } = parse(practice ? practiceSchema : fileSchema, req.body)
  if (practice && req.files?.length) throw new ApiError(400, 'Practice homework uses questions.')
  validateDueDate(details.dueDate)
  if (req.files?.length) await findLesson(req.organizationId, batchId, lessonPlanId)
  const homework = await withAttachments(req.files, (attachments) => transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    validateDueDate(details.dueDate)
    const lesson = await findLesson(organizationId, batchId, lessonPlanId, session)

    const [created] = await Homework.create([{
      ...details, dueDate: details.dueDate || undefined, attachments,
      organizationId, batchId, lessonPlanId, createdBy: req.user._id,
      lessonTitle: lesson.title, chapter: lesson.chapter, topic: lesson.topic,
    }], { session })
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
    if (homework.type === 'practice' && uploadCount) throw new ApiError(400, 'Practice homework uses questions.')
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
    const removed = current.attachments.filter(({ _id }) => selected.has(String(_id)))
    current.set(changes)
    if (changes.dueDate === '') current.dueDate = undefined
    current.attachments = [...retained, ...uploaded]
    await current.save({ session })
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
  if (homework.type === 'practice') throw new ApiError(400, 'Practice homework uses questions.')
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
    classStudentIds(organizationId, homework.batchId),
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
      .select('studentId file remarks reviewedAt createdAt autoSubmitted result.score result.total').sort({ createdAt: -1, _id: -1 })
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

async function reviewSubmission(req, changes) {
  const homeworkId = parse(objectId, req.params.id)
  const submissionId = parse(objectId, req.params.submissionId)
  return transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    await findHomework(req, session)
    const updated = await HomeworkSubmission.findOneAndUpdate(
      { _id: submissionId, homeworkId, organizationId },
      { $set: { ...changes, reviewedAt: new Date(), reviewedBy: req.user._id } },
      { session, returnDocument: 'after' },
    ).select('remarks reviewedAt')
    if (!updated) throw new ApiError(404, 'Submission not found.')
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
