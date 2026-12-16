import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import ApiError from './ApiError.js'
import { batchAccessFields, batchCategory, batchCategoryFilter, canAccessBatch, registeredBatchActor } from './batchAccess.js'

export { classStudentIds } from './batchAccess.js'

export async function studentWorkspace(userId, session = null, loginOrganizationId, { includeUploadedLogo = false } = {}) {
  const student = await Student.findOne({
    userId, status: 'ACTIVE',
    ...(loginOrganizationId && { organizationId: loginOrganizationId }),
  }).select('name organizationId studyFeedback').session(session).lean()
  if (!student) throw new ApiError(403, 'Ask your organization to enable access to your student portal.')

  const { organizationId } = student
  const organization = await Organization.findOne({ _id: organizationId, status: 'ACTIVE' })
    .select(includeUploadedLogo ? 'name primarySubject logo uploadedLogo' : 'name primarySubject logo')
    .session(session).lean()
  if (!organization) throw new ApiError(403, 'Your organization is currently unavailable.')

  const enrollments = await Enrollment.find({ organizationId, studentId: student._id }).session(session).lean()
  const activeBatches = await Batch.find({
    organizationId, status: 'ACTIVE', $or: [
      { _id: { $in: enrollments.filter(({ billingEndedBefore }) => !billingEndedBefore).map(({ batchId }) => batchId) } },
      ...batchCategoryFilter('special').$or,
    ],
  }).select(batchAccessFields).session(session).lean()
  const actor = registeredBatchActor(organizationId, student._id, enrollments, activeBatches)
  const enrolledClasses = actor.regularBatches
  const classes = activeBatches.filter((batch) => canAccessBatch(actor, batch))
    .map(({ accessPolicy, eligibleClasses, studentAccess, ...batch }) => ({ ...batch, batchType: batchCategory(batch) }))

  return { student, organization, organizationId, enrollments, enrolledClasses, classes }
}
