import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import ApiError from './ApiError.js'

function classLabels(classes) {
  return new Set(classes.flatMap(({ name, className }) => [name, className])
    .map((value) => value?.trim().toLowerCase()).filter(Boolean))
}

function specialAccess({ studentAccess, eligibleClasses = [] }, labels) {
  return studentAccess === 'ORGANIZATION' || eligibleClasses.some((value) => labels.has(value?.trim().toLowerCase()))
}

export async function classStudentIds(organizationId, batchId, session = null) {
  const active = { organizationId, status: 'ACTIVE' }
  const batch = await Batch.findOne({ ...active, _id: batchId }).select('type studentAccess eligibleClasses').session(session).lean()
  if (!batch) return []

  let batchIds = [batch._id]
  if (batch.type === 'GRAMMAR_SPECIAL') {
    const classes = await Batch.find(active).select('name className').session(session).lean()
    batchIds = classes.filter((item) => item._id.equals(batch._id) || specialAccess(batch, classLabels([item])))
      .map(({ _id }) => _id)
  }

  return Enrollment.distinct('studentId', { organizationId, batchId: { $in: batchIds }, billingEndedBefore: null }).session(session)
}

export async function studentWorkspace(userId, session = null, loginOrganizationId, { includeUploadedLogo = false } = {}) {
  const student = await Student.findOne({
    userId, status: { $nin: ['BLOCKED', 'DELETED'] },
    ...(loginOrganizationId && { organizationId: loginOrganizationId }),
  }).select('name organizationId studyFeedback').session(session).lean()
  if (!student) throw new ApiError(403, 'Ask your organization to enable access to your student portal.')

  const { organizationId } = student
  const organization = await Organization.findOne({ _id: organizationId, status: 'ACTIVE' })
    .select(includeUploadedLogo ? 'name primarySubject logo uploadedLogo' : 'name primarySubject logo')
    .session(session).lean()
  if (!organization) throw new ApiError(403, 'Your organization is currently unavailable.')

  const enrollments = await Enrollment.find({ organizationId, studentId: student._id }).session(session).lean()
  const enrolledClasses = await Batch.find({
    organizationId, status: 'ACTIVE', _id: {
      $in: enrollments.filter(({ billingEndedBefore }) => !billingEndedBefore).map(({ batchId }) => batchId),
    },
  }).select('name type className classTypeName schedule').session(session).lean()
  const classes = [...enrolledClasses]

  if (classes.length) {
    const labels = classLabels(classes)
    const specials = await Batch.find({
      organizationId, status: 'ACTIVE', type: 'GRAMMAR_SPECIAL', _id: { $nin: classes.map(({ _id }) => _id) },
    }).select('name type className classTypeName schedule studentAccess eligibleClasses').session(session).lean()

    classes.push(...specials.filter((batch) => specialAccess(batch, labels)))
  }

  return { student, organization, organizationId, enrollments, enrolledClasses, classes }
}
