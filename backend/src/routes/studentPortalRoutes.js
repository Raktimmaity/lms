import { Router } from 'express'
import FeePayment from '../models/FeePayment.js'
import LessonPlan from '../models/LessonPlan.js'
import Homework, { homeworkDetails, publicHomework } from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import StudyResource from '../models/StudyResource.js'
import ApiResponse from '../utils/ApiResponse.js'
import { billingMonth, enrollmentFees } from '../utils/feeCalendar.js'
import { planDetails, scheduledSlot } from '../utils/lessonSchedule.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import studentHomeworkRoutes from './studentHomeworkRoutes.js'

const router = Router()

router.use('/homework', studentHomeworkRoutes)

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
      organizationId, batchId: { $in: classes.map(({ _id }) => _id) }, date: { $gte: today },
    }).select(planDetails).sort({ date: 1, startTime: 1 }).lean() : [],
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

  const byClass = Map.groupBy(plans, ({ batchId }) => String(batchId))
  const visibleClasses = classes.map((batch) => ({
    _id: batch._id, name: batch.name, type: batch.type, classTypeName: batch.classTypeName, schedule: batch.schedule,
    lessonPlans: (byClass.get(String(batch._id)) ?? []).filter(({ date, startTime }) => scheduledSlot(batch, date, startTime)),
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
