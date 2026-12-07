import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import ApiError from './ApiError.js'

function classLabel(value) {
  return value?.trim().toLowerCase()
}

export async function studentWorkspace(userId, session = null) {
  const student = await Student.findOne({
    userId, status: { $nin: ['BLOCKED', 'DELETED'] },
  }).select('name organizationId').session(session).lean()
  if (!student) throw new ApiError(403, 'Ask your organization to enable access to your student portal.')

  const { organizationId } = student
  const organization = await Organization.findOne({ _id: organizationId, status: 'ACTIVE' }).select('name primarySubject').session(session).lean()
  if (!organization) throw new ApiError(403, 'Your organization is currently unavailable.')

  const enrollments = await Enrollment.find({ organizationId, studentId: student._id }).session(session).lean()
  const classes = await Batch.find({
    organizationId, status: 'ACTIVE', _id: {
      $in: enrollments.filter(({ billingEndedBefore }) => !billingEndedBefore).map(({ batchId }) => batchId),
    },
  }).select('name type className classTypeName schedule').session(session).lean()

  if (classes.length) {
    const labels = new Set(classes.flatMap(({ name, className }) => [classLabel(name), classLabel(className)]).filter(Boolean))
    const specials = await Batch.find({
      organizationId, status: 'ACTIVE', type: 'GRAMMAR_SPECIAL', _id: { $nin: classes.map(({ _id }) => _id) },
    }).select('name type className classTypeName schedule studentAccess eligibleClasses').session(session).lean()

    classes.push(...specials.filter(({ studentAccess, eligibleClasses = [] }) =>
      studentAccess === 'ORGANIZATION' || eligibleClasses.some((value) => labels.has(classLabel(value)))))
  }

  return { student, organization, organizationId, enrollments, classes }
}
