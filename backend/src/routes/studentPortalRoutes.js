import { Router } from 'express'
import { z } from 'zod'
import { cacheRead, cacheTtlHeader } from '../middleware/readCache.js'
import Batch from '../models/Batch.js'
import FeePayment from '../models/FeePayment.js'
import LessonPlan, { lessonContentDetails, studentLessonSummary } from '../models/LessonPlan.js'
import Homework, { homeworkDetails, homeworkForBatches, publicHomework } from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import ClassTestEntry from '../models/ClassTestEntry.js'
import { studentWeakAreas } from '../utils/weakAreas.js'
import { closedTestResult, testEntryEnd, testResultAt } from '../utils/classTest.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import StudyResource from '../models/StudyResource.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { dictionarySuggestions, lookupDictionary } from '../utils/dictionary.js'
import { billingMonth, enrollmentFees } from '../utils/feeCalendar.js'
import { groupBy } from '../utils/groupBy.js'
import { sendHomeworkFile } from '../utils/homeworkStorage.js'
import { planDetails, scheduledSlot } from '../utils/lessonSchedule.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { lessonPractice } from './lessonPractice.js'
import { objectId, parse } from '../utils/validation.js'
import { wordOfDay } from '../utils/wordOfDay.js'
import studentHomeworkRoutes from './studentHomeworkRoutes.js'
import sundayPractice from './sundayPractice.js'
import studentNotificationRoutes from './studentNotificationRoutes.js'
import { studentDoubtRoutes } from './lessonDoubtRoutes.js'

const router = Router()
const dictionaryWord = z.string().trim().toLowerCase().max(64)
  .regex(/^[a-z]+(?:[' -][a-z]+)*$/, 'Enter an English word or phrase.')
router.use('/homework', studentHomeworkRoutes)
router.use('/sunday-practice', sundayPractice)
router.use(studentNotificationRoutes)
router.use(studentDoubtRoutes)
router.get('/weak-areas', async (req, res) => {
  const { student, organizationId } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const areas = await studentWeakAreas(organizationId, student._id)
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Study progress', areas))
})

router.get('/study-feedback', async (req, res) => {
  const { student } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  res.json(new ApiResponse('Study feedback retrieved', student.studyFeedback ?? null))
})
router.get('/dictionary/suggestions/:word', cacheRead, async (req, res) => {
  const word = parse(dictionaryWord, req.params.word)
  try {
    const suggestions = await dictionarySuggestions(word)
    res.json(new ApiResponse('Dictionary suggestions retrieved', suggestions))
  } catch {
    throw new ApiError(503, 'Dictionary suggestions are temporarily unavailable.')
  }
})
router.get(['/dictionary/definitions/:word', '/dictionary/:word'], cacheRead, async (req, res) => {
  const word = parse(dictionaryWord, req.params.word)
  const retryMissing = req.get('Cache-Control')?.includes('no-cache')
  res.json(new ApiResponse('Dictionary entry retrieved', await lookupDictionary(word, { retryMissing })))
})
router.get('/word-of-the-day', async (_req, res) => {
  const { word, expiresAt } = await wordOfDay()
  res.set(cacheTtlHeader, String(Math.max(0, expiresAt - Date.now())))
  res.json(new ApiResponse('Word of the day retrieved', word))
})

async function findStudentLesson(req, fields) {
  const id = parse(objectId, req.params.id)
  req.studentContext = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const { organizationId, classes } = req.studentContext
  return LessonPlan.findOne({
    _id: id, organizationId, batchId: { $in: classes.map(({ _id }) => _id) },
  }).select(fields)
}

router.get('/lesson-plans/:id/materials/:fileId', async (req, res) => {
  const fileId = parse(objectId, req.params.fileId)
  const plan = await findStudentLesson(req, 'materials')
  const file = plan?.materials.id(fileId)
  if (!file) throw new ApiError(404, 'Study material not found.')
  await sendHomeworkFile(res, file, { lesson: true, previewText: req.query.preview === 'text' })
})

const practice = lessonPractice(findStudentLesson, async (req, plan, result) => {
  const { organizationId, student } = req.studentContext
  const { chapter, topic, title } = plan
  await PracticeProgress.updateOne(
    { organizationId, studentId: student._id, source: 'lesson', setKey: String(plan._id) },
    { $set: { scores: [{ chapter, topic, title, score: result.score, total: result.total }] } },
    { upsert: true },
  )
})
router.get('/lesson-plans/:id/practice', practice.get)
router.post('/lesson-plans/:id/practice', practice.submit)

router.get('/syllabus', async (req, res) => {
  const { organizationId, classes } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const syllabusPlans = classes.length ? await LessonPlan.find({
    organizationId, batchId: { $in: classes.map(({ _id }) => _id) },
  }).select('chapter completedAt -_id').sort({ createdAt: 1, _id: 1 }).lean() : []

  const syllabusChapters = new Map()
  for (const plan of syllabusPlans) {
    const chapter = plan.chapter?.trim().replace(/\s+/g, ' ')
    if (!chapter) continue
    const key = chapter.toLowerCase()
    const progress = syllabusChapters.get(key) ?? { chapter, total: 0, completed: 0 }
    progress.total += 1
    if (plan.completedAt) progress.completed += 1
    syllabusChapters.set(key, progress)
  }

  res.set('Cache-Control', 'private, no-store')
  res.json(new ApiResponse('Syllabus retrieved', [...syllabusChapters.values()]))
})

router.get('/portal', async (req, _res, next) => {
  req.studentContext = await studentWorkspace(req.user._id, null, req.loginOrganization._id, { includeUploadedLogo: true })
  next()
}, cacheRead, async (req, res) => {
  const { student, organization, organizationId, enrollments, enrolledClasses, classes } = req.studentContext

  const currentMonth = billingMonth()
  const { today, upcomingSpecial, upcomingClasses } = summarizeUpcomingClasses(classes, new Date(), Infinity)
  const feeEnrollments = enrollments.filter(({ monthlyFee }) => monthlyFee > 0)
  const classIds = classes.map(({ _id }) => _id)
  const [resources, payments, plans, homework, feeClasses] = await Promise.all([
    classes.length ? StudyResource.find({
      organizationId, archivedAt: null, $or: [{ batchId: null }, { batchId: { $in: classIds } }],
    }).select('category title content createdAt batchId').sort({ createdAt: -1, _id: -1 }).lean() : [],
    feeEnrollments.length ? FeePayment.find({
      organizationId, enrollmentId: { $in: feeEnrollments.map(({ _id }) => _id) },
      billingMonth: { $lt: currentMonth },
    }).select('enrollmentId billingMonth amountPaise').lean() : [],
    classes.length ? LessonPlan.find({
      organizationId, batchId: { $in: classIds },
      $or: [{ date: { $gte: today } }, { completedAt: { $ne: null } }, ...lessonContentDetails.split(' ').map((field) => ({
        [`${field}.0`]: { $exists: true },
      }))],
    }).select(`${planDetails} ${lessonContentDetails}`).sort({ date: 1, startTime: 1 }).lean() : [],
    classes.length ? Homework.find({
      organizationId, deletedAt: null, ...homeworkForBatches(classIds),
    }).select(`${homeworkDetails} questions.points`).sort({ createdAt: -1, _id: -1 }).lean() : [],
    feeEnrollments.length ? Batch.find({
      organizationId, _id: { $in: feeEnrollments.map(({ batchId }) => batchId) },
    }).select('name').lean() : [],
  ])

  const paidByEnrollment = groupBy(payments, ({ enrollmentId }) => String(enrollmentId))
  const feeClassNames = new Map(feeClasses.map(({ _id, name }) => [String(_id), name]))
  const fees = feeEnrollments.map((enrollment) => {
    const paid = new Map((paidByEnrollment.get(String(enrollment._id)) ?? [])
      .map(({ billingMonth, amountPaise }) => [billingMonth, amountPaise / 100]))
    const { feeHistory, ...summary } = enrollmentFees(enrollment, paid.keys(), currentMonth, true)
    return {
      ...summary,
      feeHistory: feeHistory.map((item) => ({
        ...item,
        amount: paid.get(item.billingMonth) ?? item.amount,
        enrollmentId: enrollment._id,
        className: feeClassNames.get(String(enrollment.batchId)),
      })),
    }
  })
  const feeSummary = fees.length ? {
    pendingFees: fees.reduce((total, fee) => total + Math.round(fee.pendingFees * 100), 0) / 100,
    nextDueDate: fees.map(({ nextFee }) => nextFee?.dueDate).filter(Boolean).sort()[0],
    history: fees.flatMap(({ feeHistory }) => feeHistory).sort((a, b) => b.billingMonth.localeCompare(a.billingMonth)),
  } : null

  const lessonSummaries = plans.map(studentLessonSummary)
  const byClass = groupBy(lessonSummaries, ({ batchId }) => String(batchId))
  const visibleClasses = classes.map((batch) => ({
    _id: batch._id, name: batch.name, type: batch.type, batchType: batch.batchType, classTypeName: batch.classTypeName, schedule: batch.schedule,
    lessonPlans: (byClass.get(String(batch._id)) ?? []).filter((plan) =>
      plan.materials.length || plan.videos?.length || plan.practiceQuestionCount ||
      (plan.date >= today && scheduledSlot(batch, plan.date, plan.startTime))),
  }))
  const lessonFor = (slot) => byClass.get(String(slot.batchId))?.find(({ date, startTime }) =>
    date === slot.date && startTime === slot.startTime)
  const upcomingSlots = upcomingClasses.map((slot) => ({ ...slot, lessonPlanId: lessonFor(slot)?._id }))
  let upcoming = upcomingSpecial && !lessonFor(upcomingSpecial)?.completedAt
    ? upcomingSpecial
    : upcomingClasses.find((slot) => !lessonFor(slot)?.completedAt)
  if (!upcoming) {
    // Each timetable slot repeats weekly. Check its next occurrence when this week's lessons are complete.
    for (const slot of upcomingClasses) {
      const date = new Date(`${slot.date}T00:00:00Z`)
      let next = slot
      do {
        date.setUTCDate(date.getUTCDate() + 7)
        next = { ...next, date: date.toISOString().slice(0, 10), delay: next.delay + 7 * 24 * 60 }
      } while (lessonFor(next)?.completedAt)
      if (!upcoming || next.delay < upcoming.delay) upcoming = next
    }
  }
  const homeUpcoming = upcoming ? { ...upcoming, lessonPlan: lessonFor(upcoming) } : null
  const classNames = new Map(classes.map(({ _id, name }) => [String(_id), name]))
  const completedClasses = lessonSummaries.filter(({ completedAt }) => completedAt).map((plan) => ({
    batchId: plan.batchId, name: classNames.get(String(plan.batchId)), date: plan.date,
    startTime: plan.startTime, endTime: plan.endTime, lessonPlan: plan,
  }))
  const studentScope = { organizationId, studentId: student._id }
  const [submissions, entries] = await Promise.all([
    homework.length ? HomeworkSubmission.find({
      ...studentScope, homeworkId: { $in: homework.map(({ _id }) => _id) },
    }).select('homeworkId file remarks gradePercent reviewedAt createdAt autoSubmitted result.score result.total result.pendingGrading').lean() : [],
    homework.some(item => item.type === 'class-test')
      ? ClassTestEntry.distinct('homeworkId', { ...studentScope, homeworkId: {
        $in: homework.filter(({ type }) => type === 'class-test').map(({ _id }) => _id),
      } }) : [],
  ])
  const started = new Set(entries.map(String))
  const byHomework = new Map(submissions.map(({ homeworkId, file, ...item }) =>
    [String(homeworkId), { ...item, file: homeworkFileDetails(file) }]))
  res.json(new ApiResponse('Student portal retrieved', {
    student: { name: student.name, classNames: enrolledClasses.map(({ name }) => name) },
    organization: {
      name: organization.name,
      logo: organization.uploadedLogo || organization.logo,
      primarySubject: organization.primarySubject || 'English',
    },
    upcoming: homeUpcoming, upcomingClasses: upcomingSlots, completedClasses, classes: visibleClasses,
    resources, fees: feeSummary,
    homework: homework.map((item) => {
      const id = String(item._id)
      const isTest = item.type === 'class-test'
      const resultAt = isTest ? testResultAt(item) : null
      const began = started.has(id)
      let submission = byHomework.get(id)
      if (!submission && isTest && Date.now() > resultAt) {
        const result = closedTestResult(item, began)
        submission = { result, absent: result.absent, autoSubmitted: result.autoSubmitted, createdAt: new Date(resultAt) }
      }
      return {
        ...publicHomework(item), className: item.testClassName ?? classNames.get(String(item.batchId)),
        ...(isTest && { entryEndsAt: testEntryEnd(item), started: began, resultAt }),
        submission,
      }
    }),
  }))
})

export default router
