import { Router } from 'express'
import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import Student from '../models/Student.js'
import Organization from '../models/Organization.js'
import StudyResource from '../models/StudyResource.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { billingMonth, enrollmentFees } from '../utils/feeCalendar.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'

const router = Router()

function classLabel(value) {
  return value?.trim().toLowerCase()
}

router.get('/portal', async (req, res) => {
  const student = await Student.findOne({
    userId: req.user._id, status: { $nin: ['BLOCKED', 'DELETED'] },
  }).select('name organizationId').lean()
  if (!student) throw new ApiError(403, 'Ask your organization to enable access to your student portal.')

  const { organizationId } = student
  const organization = await Organization.findOne({ _id: organizationId, status: 'ACTIVE' }).select('name').lean()
  if (!organization) throw new ApiError(403, 'Your organization is currently unavailable.')

  const enrollments = await Enrollment.find({ organizationId, studentId: student._id }).lean()
  const classes = await Batch.find({
    organizationId, status: 'ACTIVE', _id: {
      $in: enrollments.filter(({ billingEndedBefore }) => !billingEndedBefore).map(({ batchId }) => batchId),
    },
  }).select('name type className schedule').lean()

  if (classes.length) {
    const labels = new Set(classes.flatMap(({ name, className }) => [classLabel(name), classLabel(className)]).filter(Boolean))
    const specials = await Batch.find({
      organizationId, status: 'ACTIVE', type: 'GRAMMAR_SPECIAL', _id: { $nin: classes.map(({ _id }) => _id) },
    }).select('name type className schedule studentAccess eligibleClasses').lean()

    classes.push(...specials.filter(({ studentAccess, eligibleClasses = [] }) =>
      studentAccess === 'ORGANIZATION' || eligibleClasses.some((value) => labels.has(classLabel(value)))))
  }

  const currentMonth = billingMonth()
  const [resources, payments] = await Promise.all([
    classes.length ? StudyResource.find({
      organizationId, $or: [{ batchId: null }, { batchId: { $in: classes.map(({ _id }) => _id) } }],
    }).select('category title content createdAt').sort({ createdAt: -1, _id: -1 }).lean() : [],
    FeePayment.find({
      organizationId, enrollmentId: { $in: enrollments.map(({ _id }) => _id) },
      billingMonth: { $lt: currentMonth },
    }).select('enrollmentId billingMonth').lean(),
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

  const { upcomingSpecial, upcomingClasses } = summarizeUpcomingClasses(classes)
  res.json(new ApiResponse('Student portal retrieved', {
    student: { name: student.name },
    organization: { name: organization.name },
    upcoming: upcomingSpecial ?? upcomingClasses[0] ?? null,
    classes: classes.map(({ _id, name, type, schedule }) => ({ _id, name, type, schedule })),
    resources, fees: feeSummary,
  }))
})

export default router
