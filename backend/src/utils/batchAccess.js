import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import Student from '../models/Student.js'

export { accessModes, batchCategories, specialAccessModes } from '../models/Batch.js'

export function batchCategory(batch) {
  return batch.batchType ?? (batch.type === 'GRAMMAR_SPECIAL' ? 'special' : 'regular')
}

// Older private rooms may still have an ACTIVE status with closed enrollment.
export function effectiveBatchStatus(batch) {
  return batch.batchType === 'private' && batch.privateRoom?.enrollmentStatus !== 'OPEN' ? 'INACTIVE' : batch.status
}

export function batchStatusFilter(status) {
  const closed = { batchType: 'private', 'privateRoom.enrollmentStatus': { $ne: 'OPEN' } }
  if (status === 'ACTIVE') return { status, $nor: [closed] }
  if (status === 'INACTIVE') return { $or: [{ status }, closed] }
  return {}
}

export function batchCategoryFilter(category) {
  if (category === 'private') return { batchType: category }
  return { $or: [
    { batchType: category },
    { batchType: { $exists: false }, type: category === 'special' ? 'GRAMMAR_SPECIAL' : { $ne: 'GRAMMAR_SPECIAL' } },
  ] }
}

export const batchAccessFields = 'organizationId status name type batchType accessPolicy className classTypeName schedule studentAccess eligibleClasses'
export const classKey = (value) => value?.trim().toLowerCase()

export function academicClassLabel(batch) {
  const explicit = batch.className?.trim()
  if (explicit) return explicit
  const grade = /^class\s+(\d{1,2})\b/i.exec(batch.name?.trim() ?? '')
  return grade ? `Class ${Number(grade[1])}` : batch.name?.trim()
}

export function canAccessBatch(actor, batch) {
  if (!actor.organizationId || String(actor.organizationId) !== String(batch.organizationId) || batch.status !== 'ACTIVE') return false
  if (actor.kind !== 'student' || !actor.studentId || batchCategory(batch) === 'private') return false

  if (batchCategory(batch) === 'regular') return actor.enrolledIds.has(String(batch._id))

  const policy = batch.accessPolicy
  if (!policy) {
    if (actor.enrolledIds.has(String(batch._id))) return true
    return actor.legacyEnrolledBatches.length > 0 && (batch.studentAccess === 'ORGANIZATION' ||
      (batch.eligibleClasses ?? []).some((value) => actor.legacyLabels.has(classKey(value))))
  }

  switch (policy.mode) {
    case 'all_registered':
      return true
    case 'selected_classes':
      return policy.allowedClasses.some((value) => actor.labels.has(classKey(value)))
    case 'selected_batches':
      return policy.allowedBatchIds.some((id) => actor.regularIds.has(String(id)))
    case 'selected_students':
      return policy.allowedStudentIds.some((id) => String(id) === String(actor.studentId))
    default:
      return false
  }
}

export function registeredBatchActor(organizationId, studentId, enrollments, activeBatches) {
  const enrolledIds = new Set(enrollments.filter(({ billingEndedBefore }) => !billingEndedBefore).map(({ batchId }) => String(batchId)))
  const legacyEnrolledBatches = activeBatches.filter((batch) => batch.status === 'ACTIVE' &&
    enrolledIds.has(String(batch._id)) && batchCategory(batch) !== 'private')
  const regularBatches = legacyEnrolledBatches.filter((batch) => batchCategory(batch) === 'regular')
  return {
    kind: 'student', organizationId, studentId, enrolledIds, regularBatches, legacyEnrolledBatches,
    legacyLabels: new Set(legacyEnrolledBatches.flatMap(({ name, className }) => [classKey(name), classKey(className)]).filter(Boolean)),
    regularIds: new Set(regularBatches.map(({ _id }) => String(_id))),
    labels: new Set(regularBatches.map((batch) => classKey(academicClassLabel(batch))).filter(Boolean)),
  }
}

export async function classStudentIds(organizationId, batchId, session = null) {
  const batch = await Batch.findOne({ organizationId, _id: batchId, status: 'ACTIVE' }).select(batchAccessFields).session(session).lean()
  return (await classStudents(batch, session)).map(({ _id }) => _id)
}

export async function classStudents(batch, session = null, fields = '_id') {
  if (!batch || batch.status !== 'ACTIVE' || batchCategory(batch) === 'private') return []
  const { organizationId } = batch

  const special = batchCategory(batch) === 'special'
  const batches = special ? await Batch.find({
    organizationId, status: 'ACTIVE', ...(batch.accessPolicy ? batchCategoryFilter('regular') : { batchType: { $ne: 'private' } }),
  }).select(batchAccessFields).session(session).lean() : [batch]

  const enrollments = await Enrollment.find({
    organizationId, billingEndedBefore: null, batchId: { $in: [...batches.map(({ _id }) => _id), batch._id] },
  }).select('studentId batchId').session(session).lean()
  const byStudent = new Map()
  for (const enrollment of enrollments) {
    const id = String(enrollment.studentId)
    if (!byStudent.has(id)) byStudent.set(id, [])
    byStudent.get(id).push(enrollment)
  }
  const candidates = special && batch.accessPolicy?.mode === 'all_registered' ? {}
    : special && batch.accessPolicy?.mode === 'selected_students' ? { _id: { $in: batch.accessPolicy.allowedStudentIds } }
      : { _id: { $in: [...byStudent.keys()] } }
  const students = await Student.find({
    organizationId, status: 'ACTIVE', userId: { $ne: null }, ...candidates,
  }).select(fields).session(session).lean()
  return students.filter(({ _id }) => canAccessBatch(
    registeredBatchActor(organizationId, _id, byStudent.get(String(_id)) ?? [], batches), batch,
  ))
}

export async function attachBatchParticipantCounts(batches, onParticipant) {
  const byOrganization = new Map()
  for (const batch of batches) {
    const id = String(batch.organizationId?._id ?? batch.organizationId)
    if (!byOrganization.has(id)) byOrganization.set(id, [])
    byOrganization.get(id).push(batch)
  }

  await Promise.all([...byOrganization].map(async ([organizationId, items]) => {
    const counted = items.filter((batch) => batchCategory(batch) === 'regular' ||
      (batchCategory(batch) === 'special' && batch.status === 'ACTIVE'))
    const specials = counted.filter((batch) => batchCategory(batch) === 'special')
    items.forEach((batch) => { batch.participantCount = 0 })
    if (!counted.length) return

    const sourceCategories = specials.some((batch) => !batch.accessPolicy)
      ? { batchType: { $ne: 'private' } } : batchCategoryFilter('regular')
    const sourceBatches = specials.length
      ? await Batch.find({ organizationId, status: 'ACTIVE', ...sourceCategories }).select(batchAccessFields).lean()
      : counted
    const enrollments = await Enrollment.find({
      organizationId, billingEndedBefore: null, batchId: { $in: [...sourceBatches, ...counted].map(({ _id }) => _id) },
    }).select('studentId batchId').lean()
    const byStudent = new Map()
    for (const enrollment of enrollments) {
      const key = String(enrollment.studentId)
      if (!byStudent.has(key)) byStudent.set(key, [])
      byStudent.get(key).push(enrollment)
    }
    const allRegistered = specials.some((batch) => batch.accessPolicy?.mode === 'all_registered')
    const selectedIds = specials.flatMap((batch) => batch.accessPolicy?.mode === 'selected_students' ? batch.accessPolicy.allowedStudentIds : [])
    const students = await Student.find({
      organizationId, status: 'ACTIVE', userId: { $ne: null },
      ...(!allRegistered && { _id: { $in: [...byStudent.keys(), ...selectedIds] } }),
    }).select('_id').lean()
    const targets = counted.map((batch) => ({ ...batch, organizationId, status: 'ACTIVE' }))
    for (const { _id } of students) {
      const actor = registeredBatchActor(organizationId, _id, byStudent.get(String(_id)) ?? [], sourceBatches)
      targets.forEach((batch, index) => {
        if (canAccessBatch(actor, batch)) {
          counted[index].participantCount++
          onParticipant?.(batch._id, _id)
        }
      })
    }
  }))
}
