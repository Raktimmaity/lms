import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import Membership from '../models/OrganizationMembership.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import User from '../models/User.js'
import { billingMonth, enrollmentFees } from './feeCalendar.js'
import { organizationFeeTotals } from './feeTotals.js'
import { lessonClock } from './lessonSchedule.js'
import { recordStudentNotification, recordTeacherNotification } from './studentNotifications.js'

const day = 86_400_000

function feeEnrollmentFilter(organizationId, month) {
  return { organizationId, monthlyFee: { $gt: 0 }, firstBillingMonth: { $lt: month } }
}

async function unpaidStudents(enrollments, organizationId, month) {
  const payments = await FeePayment.find({
    organizationId, enrollmentId: { $in: enrollments.map(({ _id }) => _id) }, billingMonth: { $lt: month },
  }).select('enrollmentId billingMonth').lean()
  const paid = new Map()
  for (const { enrollmentId, billingMonth: paidMonth } of payments) {
    const key = String(enrollmentId)
    if (!paid.has(key)) paid.set(key, [])
    paid.get(key).push(paidMonth)
  }
  return enrollments.filter((enrollment) =>
    enrollmentFees(enrollment, paid.get(String(enrollment._id)) ?? [], month).pendingFees > 0)
    .map(({ studentId }) => studentId)
}

export async function hasUnpaidFees(organizationId, studentId) {
  const month = billingMonth()
  if (!studentId) return (await organizationFeeTotals(organizationId, month)).pendingFees > 0
  const enrollments = await Enrollment.find({ ...feeEnrollmentFilter(organizationId, month), studentId }).lean()
  return (await unpaidStudents(enrollments, organizationId, month)).length > 0
}

export async function scanFeeReminders(now) {
  const clock = lessonClock(new Date(now))
  if (clock.time < '09:00' || clock.time >= '20:00') return
  const date = new Date(`${clock.date}T00:00:00Z`)
  const monday = new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * day).toISOString().slice(0, 10)
  const month = billingMonth(new Date(now))
  // A new billing month can make another installment payable during the same week.
  const reminderKey = `fees/${month}/${monday}`
  const reminderEndsAt = new Date(now + day)
  const organizations = Organization.find({ status: 'ACTIVE' }).select('teacherAccountId').lean().cursor()
  for await (const { _id: organizationId, teacherAccountId } of organizations) {
    if (!(await hasUnpaidFees(organizationId))) continue
    const members = await Membership.distinct('userId', {
      organizationId, status: 'ACTIVE', ...(teacherAccountId && { userId: teacherAccountId }),
    })
    const dedicatedElsewhere = teacherAccountId ? [] : await Organization.distinct('teacherAccountId', {
      teacherAccountId: { $in: members },
    })
    const teachers = await User.distinct('_id', {
      _id: { $in: members, $nin: dedicatedElsewhere }, role: 'TEACHER', status: 'ACTIVE',
    })
    for (const teacherId of teachers) {
      await recordTeacherNotification({
        organizationId, teacherId, reminderKey, reminderEndsAt,
        title: 'Student fees are pending', detail: 'Review outstanding payments in Pending Fees.', view: 'pending-fees',
      })
    }

    const enrollments = Enrollment.find(feeEnrollmentFilter(organizationId, month)).lean().cursor()
    await enrollments.eachAsync(async (items) => {
      const unpaid = await unpaidStudents(items, organizationId, month)
      if (!unpaid.length) return
      const studentIds = await Student.distinct('_id', {
        _id: { $in: unpaid }, organizationId, status: 'ACTIVE', userId: { $ne: null },
      })
      await recordStudentNotification({
        organizationId, studentIds, reminderKey, reminderEndsAt,
        title: 'Your tuition fees are due', detail: 'Open Fees to review your outstanding payments.', view: 'fees',
      })
    }, { batchSize: 100 })
  }
}
