import { Router } from 'express'
import { z } from 'zod'
import { cacheRead } from '../middleware/readCache.js'
import FeePayment from '../models/FeePayment.js'
import LessonPlan, { lessonContentDetails, publicLessonPlan } from '../models/LessonPlan.js'
import Homework, { homeworkDetails, publicHomework } from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import StudyResource from '../models/StudyResource.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { billingMonth, enrollmentFees } from '../utils/feeCalendar.js'
import { sendHomeworkFile } from '../utils/homeworkStorage.js'
import { planDetails, scheduledSlot } from '../utils/lessonSchedule.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { objectId, parse } from '../utils/validation.js'
import studentHomeworkRoutes from './studentHomeworkRoutes.js'

const router = Router()
const practiceSubmission = z.strictObject({
  revision: z.string().max(40),
  answers: z.record(objectId, z.union([z.number().int().min(0).max(3), z.string().trim().min(1).max(250)]))
    .refine((answers) => Object.keys(answers).length <= 20, 'Too many answers submitted.'),
})

router.use('/homework', studentHomeworkRoutes)

async function findStudentLesson(req, fields) {
  const id = parse(objectId, req.params.id)
  const { organizationId, classes } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  return LessonPlan.findOne({
    _id: id, organizationId, batchId: { $in: classes.map(({ _id }) => _id) },
  }).select(fields)
}

function studentLessonSummary(plan) {
  const { questions, ...summary } = publicLessonPlan(plan)
  return { ...summary, practiceQuestionCount: questions?.length ?? 0 }
}

router.get('/lesson-plans/:id/materials/:fileId', async (req, res) => {
  const fileId = parse(objectId, req.params.fileId)
  const plan = await findStudentLesson(req, 'materials')
  const file = plan?.materials.id(fileId)
  if (!file) throw new ApiError(404, 'Study material not found.')
  await sendHomeworkFile(res, file, { lesson: true, previewText: req.query.preview === 'text' })
})

async function findPractice(req) {
  const plan = await findStudentLesson(req, 'title questions updatedAt')
  if (!plan?.questions?.length) throw new ApiError(404, 'Practice exam not found.')
  return { plan, revision: plan.updatedAt?.toISOString() ?? '' }
}

router.get('/lesson-plans/:id/practice', async (req, res) => {
  const { plan, revision } = await findPractice(req)
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice exam retrieved', {
    title: plan.title,
    revision,
    questions: plan.questions.map(({ _id, type, prompt, options }) => ({ _id, type, prompt, options })),
  }))
})

router.post('/lesson-plans/:id/practice', async (req, res) => {
  const { revision, answers } = parse(practiceSubmission, req.body)
  const practice = await findPractice(req)
  if (revision !== practice.revision) {
    throw new ApiError(409, 'This practice exam changed. Reopen it to get the latest questions.')
  }
  const byId = new Map(practice.plan.questions.map((question) => [String(question._id), question]))
  const normalize = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const submitted = Object.keys(answers)
  if (submitted.some((id) => !byId.has(id))) {
    throw new ApiError(400, 'An answer does not match the practice exam.')
  }
  const review = [...byId].map(([questionId, question]) => {
    const multipleChoice = question.type === 'mcq'
    const correctAnswer = multipleChoice ? question.correctOption : question.answer
    const answer = answers[questionId] ?? null
    if (answer !== null && typeof answer !== (multipleChoice ? 'number' : 'string')) {
      throw new ApiError(400, 'An answer does not match the practice exam.')
    }
    const correct = answer !== null && (multipleChoice ? answer === correctAnswer : normalize(answer) === normalize(correctAnswer))
    return { questionId, answer, correctAnswer, correct }
  })
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice exam graded', {
    score: review.filter(({ correct }) => correct).length, total: review.length, answered: submitted.length, review,
  }))
})

router.get('/portal', async (req, _res, next) => {
  req.studentContext = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  next()
}, cacheRead, async (req, res) => {
  const { student, organization, organizationId, enrollments, enrolledClasses, classes } = req.studentContext

  const currentMonth = billingMonth()
  const { today, upcomingSpecial, upcomingClasses } = summarizeUpcomingClasses(classes, new Date(), Infinity)
  const [resources, payments, plans, homework] = await Promise.all([
    classes.length ? StudyResource.find({
      organizationId, archivedAt: null, $or: [{ batchId: null }, { batchId: { $in: classes.map(({ _id }) => _id) } }],
    }).select('category title content createdAt').sort({ createdAt: -1, _id: -1 }).lean() : [],
    FeePayment.find({
      organizationId, enrollmentId: { $in: enrollments.map(({ _id }) => _id) },
      billingMonth: { $lt: currentMonth },
    }).select('enrollmentId billingMonth').lean(),
    classes.length ? LessonPlan.find({
      organizationId, batchId: { $in: classes.map(({ _id }) => _id) },
      $or: [{ date: { $gte: today } }, ...lessonContentDetails.split(' ').map((field) => ({
        [`${field}.0`]: { $exists: true },
      }))],
    }).select(`${planDetails} ${lessonContentDetails}`).sort({ date: 1, startTime: 1 }).lean() : [],
    classes.length ? Homework.find({
      organizationId, deletedAt: null, batchId: { $in: classes.map(({ _id }) => _id) },
    }).select(homeworkDetails).sort({ createdAt: -1, _id: -1 }).lean() : [],
  ])

  const paidByEnrollment = Map.groupBy(payments, ({ enrollmentId }) => String(enrollmentId))
  const fees = enrollments.filter(({ monthlyFee }) => monthlyFee > 0).map((enrollment) => ({
    monthlyFee: enrollment.monthlyFee,
    ...enrollmentFees(enrollment, paidByEnrollment.get(String(enrollment._id))?.map((payment) => payment.billingMonth) ?? [], currentMonth),
  }))
  const feeSummary = fees.length ? {
    pendingFees: fees.reduce((total, fee) => total + Math.round(fee.pendingFees * 100), 0) / 100,
    nextDueDate: fees.map(({ nextFee }) => nextFee?.dueDate).filter(Boolean).sort()[0],
  } : null

  const byClass = Map.groupBy(plans.map(studentLessonSummary), ({ batchId }) => String(batchId))
  const visibleClasses = classes.map((batch) => ({
    _id: batch._id, name: batch.name, type: batch.type, classTypeName: batch.classTypeName, schedule: batch.schedule,
    lessonPlans: (byClass.get(String(batch._id)) ?? []).filter((plan) =>
      plan.materials.length || plan.videos?.length || plan.practiceQuestionCount || scheduledSlot(batch, plan.date, plan.startTime)),
  }))
  const upcoming = upcomingSpecial ?? upcomingClasses[0] ?? null
  const lessonFor = (slot) => byClass.get(String(slot.batchId))?.find(({ date, startTime }) =>
    date === slot.date && startTime === slot.startTime)
  const upcomingSlots = upcomingClasses.map((slot) => ({ ...slot, lessonPlanId: lessonFor(slot)?._id }))
  const homeUpcoming = upcoming ? { ...upcoming, lessonPlan: lessonFor(upcoming) } : null
  const classNames = new Map(classes.map(({ _id, name }) => [String(_id), name]))
  const submissions = homework.length ? await HomeworkSubmission.find({
    organizationId, studentId: student._id, homeworkId: { $in: homework.map(({ _id }) => _id) },
  }).select('homeworkId file remarks reviewedAt createdAt').lean() : []
  const byHomework = new Map(submissions.map(({ homeworkId, file, ...item }) =>
    [String(homeworkId), { ...item, file: homeworkFileDetails(file) }]))
  res.json(new ApiResponse('Student portal retrieved', {
    student: { name: student.name, classNames: enrolledClasses.map(({ name }) => name) },
    organization: { name: organization.name, primarySubject: organization.primarySubject || 'English' },
    upcoming: homeUpcoming, upcomingClasses: upcomingSlots, classes: visibleClasses,
    resources, fees: feeSummary,
    homework: homework.map((item) => ({
      ...publicHomework(item), className: classNames.get(String(item.batchId)),
      submission: byHomework.get(String(item._id)),
    })),
  }))
})

export default router
