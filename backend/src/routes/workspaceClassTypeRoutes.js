import { Router } from 'express'
import { z } from 'zod'
import Batch, { batchTypes } from '../models/Batch.js'
import ClassType, { customClassKinds } from '../models/ClassType.js'
import Organization from '../models/Organization.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { objectId, parse } from '../utils/validation.js'

const router = Router()
const schema = z.strictObject({
  name: z.string().trim().min(1, 'Enter a class type name.').max(60),
  kind: z.enum(customClassKinds),
})
const builtInKinds = [...batchTypes, 'PRIVATE']
const builtInNames = new Map([
  ['private', 'PRIVATE'], ['private room', 'PRIVATE'],
  ['regular', 'REGULAR'], ['extra', 'EXTRA'], ['grammar special', 'GRAMMAR_SPECIAL'], ['special class', 'GRAMMAR_SPECIAL'],
])

async function checkName(organizationId, nameKey, session, { id, kind } = {}) {
  const org = await Organization.findById(organizationId).session(session)
  if (kind && org.hiddenBuiltInClassTypes.includes(kind)) throw new ApiError(404, 'Class type not found.')
  const conflict = builtInKinds.some((type) => {
    if (type === kind || org.hiddenBuiltInClassTypes.includes(type)) return false
    const label = org.builtInLabels?.[type]
    return label ? label.normalize('NFKC').toLowerCase() === nameKey : builtInNames.get(nameKey) === type
  })
  const filter = { organizationId, nameKey }
  if (id) filter._id = { $ne: id }
  if (conflict || await ClassType.exists(filter).session(session)) {
    throw new ApiError(409, 'This class type already exists.')
  }
  return org.builtInLabels?.[kind]
}

router.get('/class-types', async (req, res) => {
  const items = await ClassType.find({ organizationId: req.organizationId }).select('name kind').sort({ name: 1 }).lean()
  const data = req.query.includeDefaults === 'true' ? {
    items, builtInLabels: req.builtInLabels, builtIn: builtInKinds.filter((kind) => !req.hiddenBuiltInClassTypes.includes(kind)),
  } : items
  res.json(new ApiResponse('Class types retrieved', data))
})

router.post('/class-types', async (req, res) => {
  const { name, kind } = parse(schema, req.body)
  const label = name.replace(/\s+/gu, ' ')
  const nameKey = label.normalize('NFKC').toLowerCase()
  const item = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    await checkName(organizationId, nameKey, session)
    const [created] = await ClassType.create([{
      organizationId, name: label, nameKey, kind, createdBy: req.user._id,
    }], { session })
    return { _id: created._id, name: created.name, kind: created.kind }
  })
  res.status(201).json(new ApiResponse('Class type created', item))
})

router.patch(['/class-types/built-in/:kind', '/class-types/:id'], async (req, res) => {
  const kind = req.params.kind && parse(z.enum(builtInKinds), req.params.kind)
  const id = req.params.id && parse(objectId, req.params.id)
  const name = parse(schema.pick({ name: true }), req.body).name.replace(/\s+/gu, ' ')
  const nameKey = name.normalize('NFKC').toLowerCase()
  await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const previous = await checkName(organizationId, nameKey, session, { id, kind })
    if (kind) {
      await Organization.updateOne({ _id: organizationId }, {
        $set: { [`builtInLabels.${kind}`]: name },
      }, { session })
      await Batch.updateMany({
        organizationId, classTypeId: null, classTypeName: previous ?? null,
        ...(kind === 'PRIVATE' ? { batchType: 'private' } : { type: kind, batchType: { $ne: 'private' } }),
      }, { $set: { classTypeName: name } }, { session })
    } else {
      const result = await ClassType.updateOne({ _id: id, organizationId }, { $set: { name, nameKey } }, { session })
      if (!result.matchedCount) throw new ApiError(404, 'Class type not found.')
      await Batch.updateMany({ organizationId, classTypeId: id }, { $set: { classTypeName: name } }, { session })
    }
  })
  res.json(new ApiResponse('Class type updated', { name }))
})

router.delete('/class-types/built-in/:kind', async (req, res) => {
  const kind = parse(z.enum(builtInKinds), req.params.kind)
  await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const result = await Organization.updateOne(
      { _id: organizationId, hiddenBuiltInClassTypes: { $ne: kind } },
      { $addToSet: { hiddenBuiltInClassTypes: kind } },
      { session },
    )
    if (!result.matchedCount) throw new ApiError(404, 'Class type not found.')
  })
  res.json(new ApiResponse('Class type removed'))
})

router.delete('/class-types/:id', async (req, res) => {
  const id = parse(objectId, req.params.id)
  await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const item = await ClassType.findOneAndDelete({ _id: id, organizationId }).session(session)
    if (!item) throw new ApiError(404, 'Class type not found.')
    await Batch.updateMany({ organizationId, classTypeId: item._id }, {
      $set: { classTypeId: null, classTypeName: item.name },
    }, { session })
  })
  res.json(new ApiResponse('Class type deleted'))
})

export default router
