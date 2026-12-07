import { Router } from 'express'
import { z } from 'zod'
import ClassType, { customClassKinds } from '../models/ClassType.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { parse } from '../utils/validation.js'

const router = Router()
const schema = z.strictObject({
  name: z.string().trim().min(1, 'Enter a class type name.').max(60),
  kind: z.enum(customClassKinds),
})
const builtIn = new Set(['regular', 'extra', 'grammar special', 'special class'])

router.get('/class-types', async (req, res) => {
  const items = await ClassType.find({ organizationId: req.organizationId }).select('name kind').sort({ name: 1 }).lean()
  res.json(new ApiResponse('Class types retrieved', items))
})

router.post('/class-types', async (req, res) => {
  const { name, kind } = parse(schema, req.body)
  const label = name.replace(/\s+/gu, ' ')
  const nameKey = label.normalize('NFKC').toLowerCase()
  if (builtIn.has(nameKey)) throw new ApiError(409, 'This class type already exists.')

  const item = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    if (await ClassType.exists({ organizationId, nameKey }).session(session)) {
      throw new ApiError(409, 'This class type already exists.')
    }
    const [created] = await ClassType.create([{
      organizationId, name: label, nameKey, kind, createdBy: req.user._id,
    }], { session })
    return { _id: created._id, name: created.name, kind: created.kind }
  })
  res.status(201).json(new ApiResponse('Class type created', item))
})

export default router
