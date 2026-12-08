import { Router } from 'express'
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

router.use('/homework', studentHomeworkRoutes)

router.get('/lesson-plans/:id/materials/:fileId', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const fileId = parse(objectId, req.params.fileId)
  const { organizationId, classes } = await studentWorkspace(req.user._id)
  const plan = await LessonPlan.findOne({
    _id: id, organizationId, batchId: { $in: classes.map(({ _id }) => _id) },
  }).select('materials')
  const file = plan?.materials.id(fileId)
  if (!file) throw new ApiError(404, 'Study material not found.')
  await sendHomeworkFile(res, file, { lesson: true, previewText: req.query.preview === 'text' })
})

router.get('/portal', async (req, res) => {
  const { student, organization, organizationId, enrollments, classes } = await studentWorkspace(req.user._id)

  const currentMonth = billingMonth()
  const { today, upcomingSpecial, upcomingClasses } = summarizeUpcomingClasses(classes)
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

  const byClass = Map.groupBy(plans.map(publicLessonPlan), ({ batchId }) => String(batchId))
  const visibleClasses = classes.map((batch) => ({
    _id: batch._id, name: batch.name, type: batch.type, classTypeName: batch.classTypeName, schedule: batch.schedule,
    lessonPlans: (byClass.get(String(batch._id)) ?? []).filter((plan) =>
      plan.materials.length || plan.videos?.length || plan.questions?.length || scheduledSlot(batch, plan.date, plan.startTime)),
  }))
  const upcoming = upcomingSpecial ?? upcomingClasses[0] ?? null
  if (upcoming) {
    upcoming.lessonPlan = byClass.get(String(upcoming.batchId))?.find(({ date, startTime }) =>
      date === upcoming.date && startTime === upcoming.startTime)
  }
  const classNames = new Map(classes.map(({ _id, name }) => [String(_id), name]))
  const submissions = homework.length ? await HomeworkSubmission.find({
    organizationId, studentId: student._id, homeworkId: { $in: homework.map(({ _id }) => _id) },
  }).select('homeworkId file remarks reviewedAt createdAt').lean() : []
  const byHomework = new Map(submissions.map(({ homeworkId, file, ...item }) =>
    [String(homeworkId), { ...item, file: homeworkFileDetails(file) }]))
  res.json(new ApiResponse('Student portal retrieved', {
    student: { name: student.name },
    organization: { name: organization.name, primarySubject: organization.primarySubject || 'English' },
    upcoming, classes: visibleClasses,
    resources, fees: feeSummary,
    homework: homework.map((item) => ({
      ...publicHomework(item), className: classNames.get(String(item.batchId)),
      submission: byHomework.get(String(item._id)),
    })),
  }))
})

export default router
