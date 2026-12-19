import { Router } from 'express'
import { z } from 'zod'
import Batch, { batchTypes, weekdays } from '../models/Batch.js'
import ClassType from '../models/ClassType.js'
import Student from '../models/Student.js'
import Membership from '../models/OrganizationMembership.js'
import { tuitionTypes } from '../models/Organization.js'
import { statuses } from '../models/User.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { code, lockOrganization, lockTeacher, transaction } from '../utils/management.js'
import { academicClassLabel, accessModes, attachBatchParticipantCounts, batchCategories, batchCategory, batchCategoryFilter, batchStatusFilter, classKey, effectiveBatchStatus, specialAccessModes } from '../utils/batchAccess.js'
import { invitationSecrets, newRoomPasscode, roomInvitationSlug } from '../utils/privateRooms.js'
import { batchAccessRoutes } from './batchAccessRoutes.js'
import { publicUserPhones } from '../utils/phoneProtection.js'
import { literalSearch, name, objectId, paginate, paging, parse, parsePatch } from '../utils/validation.js'

const router = Router()
const status = z.enum(statuses)
const type = z.enum(batchTypes)
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use a valid time.')
const overlaps = (a, b) => a.weekday === b.weekday && a.startTime < b.endTime && b.startTime < a.endTime
const lesson = z.strictObject({ weekday: z.enum(weekdays), startTime: time, endTime: time })
const schedule = z.array(lesson).max(21).superRefine((entries, context) => {
  entries.forEach((entry, index) => {
    if (entry.startTime >= entry.endTime) {
      context.addIssue({ code: 'custom', path: [index, 'endTime'], message: 'End time must be later than start time.' })
    }
    if (entries.slice(0, index).some((other) => overlaps(entry, other))) {
      context.addIssue({ code: 'custom', path: [index], message: 'Schedules in this batch overlap.' })
    }
  })
})
const accessPolicy = z.strictObject({
  mode: z.enum(accessModes),
  allowedClasses: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  allowedBatchIds: z.array(objectId).max(500).default([]),
  allowedStudentIds: z.array(objectId).max(1000).default([]),
})
const roomSettings = z.strictObject({
  schoolName: name, className: z.string().trim().max(80).optional(),
  section: z.string().trim().max(80).optional(),
  maxParticipants: z.number().int().min(1).max(10000).optional(),
  enrollmentExpiresAt: z.iso.datetime().nullable().optional(),
  roomExpiresAt: z.iso.datetime().nullable().optional(),
})
const fields = z.strictObject({
  organizationId: objectId, name, type,
  batchType: z.enum(batchCategories).optional(), accessPolicy: accessPolicy.optional(), privateRoom: roomSettings.optional(),
  classTypeId: objectId.nullable().default(null),
  className: z.string().trim().max(80).default(''),
  board: z.string().trim().max(80).default(''),
  teacherId: objectId.nullable().default(null),
  eligibleClasses: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  studentAccess: z.enum(['SELECTED_CLASSES', 'ORGANIZATION']).default('SELECTED_CLASSES'),
  schedule, timezone: z.literal('Asia/Kolkata').default('Asia/Kolkata'),
  monthlyFee: z.number().min(0).max(1000000).default(0),
  maxStudents: z.number().int().min(1).max(10000).optional(),
  status: status.default('ACTIVE'),
})
const scheduledBatch = fields.superRefine((value, context) => {
  if (value.batchType === 'private') return
  if (!value.schedule.length) context.addIssue({ code: 'custom', path: ['schedule'], message: 'Add a weekly schedule.' })
  if (!value.accessPolicy && batchCategory(value) === 'special' && value.type === 'GRAMMAR_SPECIAL' && value.studentAccess === 'SELECTED_CLASSES' && !value.eligibleClasses.length) {
    context.addIssue({ code: 'custom', path: ['eligibleClasses'], message: 'Enter at least one eligible class.' })
  }
})
const complete = scheduledBatch.superRefine((value, context) => {
  if (value.batchType === 'private') return
  if ((value.batchType ?? (value.type === 'GRAMMAR_SPECIAL' ? 'special' : 'regular')) === 'regular' && (!value.className || !value.board)) {
    context.addIssue({ code: 'custom', path: ['className'], message: 'Class and board are required for this batch type.' })
  }
  if (value.maxStudents === undefined) {
    context.addIssue({ code: 'custom', path: ['maxStudents'], message: 'Enter the maximum number of students.' })
  }
})
const workspaceFields = fields.omit({
  organizationId: true, teacherId: true, board: true, maxStudents: true,
})

export function createWorkspaceBatch(body, workspace) {
  const values = parse(workspaceFields, body)
  return saveBatch(null, {
    ...values, organizationId: String(workspace.organizationId), teacherId: String(workspace.userId),
  }, workspace.userId, workspace)
}

export function updateWorkspaceBatch(id, body, workspace) {
  return saveBatch(id, parsePatch(workspaceFields, body), undefined, workspace)
}

const query = z.strictObject({
  ...paging, organizationId: objectId.optional(), batchType: z.enum(batchCategories).optional(), type: type.optional(), status: status.optional(),
  className: z.string().trim().max(80).optional(),
})

export async function saveBatch(id, changes, creator, workspace) {
  return transaction(async (session) => {
    const original = id ? await Batch.findOne({ _id: id, ...(workspace && { organizationId: workspace.organizationId }) }).select(invitationSecrets).session(session) : null
    if (id && !original) throw new ApiError(404, 'Batch not found.')

    const previous = original && Object.fromEntries(Object.keys(fields.shape).map((key) => {
      const value = original.get(key)
      if (['organizationId', 'teacherId', 'classTypeId'].includes(key)) return [key, value ? String(value) : null]
      if (key === 'batchType') return [key, batchCategory(original)]
      if (key === 'accessPolicy') return [key, value && {
        mode: value.mode, allowedClasses: [...value.allowedClasses],
        allowedBatchIds: value.allowedBatchIds.map(String), allowedStudentIds: value.allowedStudentIds.map(String),
      }]
      if (key === 'privateRoom') return [key, value && Object.fromEntries(Object.keys(roomSettings.shape).map((field) => [
        field, value[field] instanceof Date ? value[field].toISOString() : value[field],
      ]))]
      if (key === 'schedule') return [key, value.map((row) => row.toObject())]
      return [key, value]
    }))
    const draft = { ...previous, ...changes }
    draft.batchType ??= batchCategory(draft)
    if (original && (draft.batchType !== batchCategory(original) || draft.organizationId.toLowerCase() !== previous.organizationId)) {
      throw new ApiError(409, 'An existing batch cannot change its access category or organization.')
    }
    if (draft.batchType === 'private') {
      if (original?.privateRoom?.enrollmentStatus !== 'OPEN') {
        if (original && changes.status === 'ACTIVE') throw new ApiError(409, 'Open enrollment before activating this room.')
        draft.status = 'INACTIVE'
      }
      draft.type = 'REGULAR'
      draft.schedule = []
      draft.monthlyFee = 0
    }
    if (!workspace && original && !Object.hasOwn(changes, 'classTypeId') &&
      (draft.type !== original.type || draft.organizationId !== String(original.organizationId))) {
      draft.classTypeId = null
    }

    let classTypeName = original && !draft.classTypeId && original.type === draft.type && !original.classTypeId
      ? original.classTypeName : undefined
    if (draft.classTypeId) {
      const classType = await ClassType.findOne({
        _id: draft.classTypeId, organizationId: draft.organizationId,
      }).select('name kind').session(session)
      if (!classType) throw new ApiError(400, 'Select a class type from this organization.')
      if ((classType.kind === 'PRIVATE') !== (draft.batchType === 'private')) {
        throw new ApiError(400, 'Choose a matching class type for this room.')
      }
      draft.type = classType.kind === 'PRIVATE' ? 'REGULAR' : classType.kind
      classTypeName = classType.name
    }
    const schema = workspace || (original && original.maxStudents === undefined) ? scheduledBatch : complete
    const values = parse(schema, draft)
    if (values.batchType !== 'private' && values.privateRoom) throw new ApiError(400, 'Private room settings require a private batch.')
    if (values.batchType === 'private' && !values.privateRoom) throw new ApiError(400, 'Enter the school name.')
    if (values.type !== 'GRAMMAR_SPECIAL') {
      values.eligibleClasses = []
      values.studentAccess = 'SELECTED_CLASSES'
    }

    const organization = await lockOrganization(values.organizationId, session)
    const builtInKind = values.batchType === 'private' ? 'PRIVATE' : values.type
    if (!values.classTypeId && !classTypeName) {
      classTypeName = organization.builtInLabels?.[builtInKind]
    }
    values.accessPolicy = previous?.accessPolicy && sameAccessPolicy(previous.accessPolicy, values.accessPolicy)
      ? previous.accessPolicy : await normalizeAccessPolicy(values, organization._id, session)
    if (workspace && !values.classTypeId && organization.hiddenBuiltInClassTypes?.includes(builtInKind) &&
      (!original || original.type !== values.type || original.classTypeId)) {
      throw new ApiError(400, 'Select a class type currently available in this organization.')
    }
    if (workspace && (organization.status !== 'ACTIVE' ||
      !(await Membership.exists({ organizationId: organization._id, userId: workspace.userId, status: 'ACTIVE' }).session(session)))) {
      throw new ApiError(403, 'This organization is unavailable to your account.')
    }
    if (workspace && !original) {
      if (values.batchType !== 'private' && (values.type === 'REGULAR') !== (values.batchType === 'regular')) {
        throw new ApiError(400, 'Choose a matching class type for this room.')
      }
      if (values.batchType === 'regular') {
        const selected = values.className && await Membership.exists({
          organizationId: organization._id, userId: workspace.userId, status: 'ACTIVE', grades: values.className,
        }).session(session)
        if (!selected) throw new ApiError(400, 'Choose a saved class from Classes before creating a regular room.')
      } else if (values.batchType === 'special') {
        if (!values.accessPolicy) throw new ApiError(400, 'Choose who can join this room.')
        values.className = ''
      }
    }
    if (organization.status !== 'ACTIVE' && (!original || values.status === 'ACTIVE')) {
      throw new ApiError(409, 'Select an active organization.')
    }
    if (values.monthlyFee > 0 && !tuitionTypes.includes(organization.type)) {
      throw new ApiError(400, 'This organization does not accept monthly tuition fees.')
    }

    const teacherIds = [...new Set([previous?.teacherId, values.teacherId].filter(Boolean).map((id) => id.toLowerCase()))].sort()
    for (const teacherId of teacherIds) {
      const teacher = await lockTeacher(teacherId, session)
      if (teacherId !== values.teacherId?.toLowerCase()) continue
      const assignmentChanged = teacherId !== previous?.teacherId || values.organizationId.toLowerCase() !== previous?.organizationId
      if (values.status === 'ACTIVE' || assignmentChanged) {
        const membership = await Membership.exists({ organizationId: values.organizationId, userId: teacherId, status: 'ACTIVE' }).session(session)
        if (teacher.status !== 'ACTIVE' || !membership) {
          throw new ApiError(409, 'The teacher needs an active membership in the selected organization.')
        }
      }

      if (values.status === 'ACTIVE') {
        const active = await Batch.find({ teacherId, status: 'ACTIVE', ...(id && { _id: { $ne: id } }) })
          .select('name schedule').session(session).lean()
        const conflict = active.find((batch) => batch.schedule.some((slot) => values.schedule.some((entry) => overlaps(slot, entry))))
        if (conflict) throw new ApiError(409, `Teacher schedule overlaps with ${conflict.name}.`)
      }
    }

    const batch = original ?? new Batch({ batchCode: code('BAT'), createdBy: creator })
    const { privateRoom, ...record } = values
    batch.set({ ...record, classTypeName })
    if (privateRoom) {
      if (batch.privateRoom) batch.privateRoom.set(privateRoom)
      else batch.privateRoom = { ...privateRoom, invitationSlug: roomInvitationSlug(), ...newRoomPasscode() }
      batch.className = privateRoom.className
    }
    return batch.save({ session })
  })
}

export async function batchCounts(filter, session = null) {
  const counts = await Promise.all(batchCategories.map((category) => Batch.countDocuments({
    $and: [filter, batchCategoryFilter(category)],
  }).session(session)))
  return { regular: counts[0], special: counts[1], private: counts[2], total: counts.reduce((sum, count) => sum + count, 0) }
}

function sameAccessPolicy(previous, next) {
  if (previous.mode !== next?.mode) return false
  const field = { selected_classes: 'allowedClasses', selected_batches: 'allowedBatchIds', selected_students: 'allowedStudentIds' }[next.mode]
  if (!field) return true
  const normalize = (values) => [...new Set(values.map(classKey))].sort().join('\n')
  return normalize(previous[field]) === normalize(next[field])
}

async function normalizeAccessPolicy(values, organizationId, session) {
  const { batchType, accessPolicy: policy } = values
  if (batchType === 'regular' || batchType === 'private') return { mode: batchType === 'regular' ? 'enrolled_only' : 'invite_only' }
  if (!policy && values.type === 'GRAMMAR_SPECIAL') return undefined
  if (!policy || !specialAccessModes.includes(policy.mode)) throw new ApiError(400, 'Select a special batch access policy.')

  const filter = { organizationId, status: 'ACTIVE' }
  const { mode } = policy
  if (mode === 'selected_classes') {
    const allowedClasses = [...new Set(policy.allowedClasses.map(classKey))]
    const batches = await Batch.find({ ...filter, ...batchCategoryFilter('regular') }).select('className name').session(session).lean()
    const available = new Set(batches.map((batch) => classKey(academicClassLabel(batch))))
    if (!allowedClasses.length || allowedClasses.some((name) => !available.has(name))) {
      throw new ApiError(400, 'Select existing academic classes in this organization.')
    }
    return { mode, allowedClasses }
  }
  if (mode === 'selected_batches' || mode === 'selected_students') {
    const batches = mode === 'selected_batches'
    const field = batches ? 'allowedBatchIds' : 'allowedStudentIds'
    const ids = [...new Set(policy[field].map((id) => id.toLowerCase()))]
    const scope = batches ? batchCategoryFilter('regular') : { userId: { $ne: null } }
    const count = await (batches ? Batch : Student).countDocuments({ ...filter, ...scope, _id: { $in: ids } }).session(session)
    if (!ids.length || count !== ids.length) throw new ApiError(400, 'Select eligible records from this organization.')
    return { mode, [field]: ids }
  }
  return { mode }
}

router.use(batchAccessRoutes())

router.post('/', async (req, res) => {
  const batch = await saveBatch(null, parse(complete, req.body), req.user._id)
  res.status(201).json(new ApiResponse('Batch created', batch))
})

router.get('/', async (req, res) => {
  const { search, className, organizationId, type, batchType, status, ...page } = parse(query, req.query)
  const filter = { ...(organizationId && { organizationId }), ...(type && { type }) }
  if (search) {
    const term = literalSearch(search)
    filter.$or = [{ name: term }, { batchCode: term }]
  }
  if (className) {
    const term = literalSearch(className)
    filter.$and = [{ $or: [{ className: term }, { eligibleClasses: term }] }]
  }
  const [results, counts] = await Promise.all([
    paginate(Batch, { $and: [filter, batchStatusFilter(status), ...(batchType ? [batchCategoryFilter(batchType)] : [])] }, page),
    batchCounts(organizationId ? { organizationId } : {}),
  ])
  results.counts = counts
  await attachBatchParticipantCounts(results.items)
  await Batch.populate(results.items, [
    { path: 'organizationId', select: 'name organizationCode status' },
    { path: 'teacherId', select: 'name username phoneUsernameEncrypted', options: { lean: true } },
  ])
  for (const batch of results.items) {
    batch.status = effectiveBatchStatus(batch)
    if (batch.teacherId) batch.teacherId = publicUserPhones(batch.teacherId)
  }
  res.json(new ApiResponse('Batches retrieved', results))
})

router.get('/:id', async (req, res) => {
  const batch = await Batch.findById(parse(objectId, req.params.id))
    .populate('organizationId', 'name organizationCode status type').populate('teacherId', 'name username phoneUsernameEncrypted').lean()
  if (!batch) throw new ApiError(404, 'Batch not found.')
  if (batch.teacherId) batch.teacherId = publicUserPhones(batch.teacherId)
  batch.status = effectiveBatchStatus(batch)
  res.json(new ApiResponse('Batch retrieved', batch))
})

router.patch('/:id', async (req, res) => {
  const batch = await saveBatch(parse(objectId, req.params.id), parsePatch(fields, req.body))
  res.json(new ApiResponse('Batch updated', batch))
})

router.patch('/:id/status', async (req, res) => {
  const batch = await saveBatch(parse(objectId, req.params.id), parse(z.strictObject({ status }), req.body))
  res.json(new ApiResponse('Batch status updated', batch))
})

export default router
