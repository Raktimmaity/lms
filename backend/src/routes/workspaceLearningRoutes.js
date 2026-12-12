import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import StudyResource, { studyCategories } from '../models/StudyResource.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
import { name, objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const resourceSchema = z.strictObject({
  title: name,
  category: z.enum(studyCategories),
  content: z.string().trim().min(1, 'Enter the learning content.').max(5000),
  batchId: objectId.nullable().default(null),
})

router.get('/learning-content', async (req, res) => {
  const page = parse(pageQuery, req.query)
  const results = await paginate(StudyResource, { organizationId: req.organizationId, archivedAt: null }, page, 'batchId category title createdAt')
  await StudyResource.populate(results.items, { path: 'batchId', match: { organizationId: req.organizationId }, select: 'name' })
  res.json(new ApiResponse('Learning content retrieved', results))
})

router.post('/learning-content', async (req, res) => {
  const values = parse(resourceSchema, req.body)
  const item = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    if (values.batchId && !(await Batch.exists({ _id: values.batchId, organizationId, status: 'ACTIVE' }).session(session))) {
      throw new ApiError(404, 'Select an active class in this organization.')
    }
    const [created] = await StudyResource.create([{ ...values, organizationId, publishedBy: req.user._id }], { session })
    await recordStudentNotification({
      organizationId, batchId: created.batchId, title: 'New learning content',
      detail: created.title, view: created.category === 'WORD_OF_DAY' ? 'home' : 'learn',
    }, session)
    return created
  })
  res.status(201).json(new ApiResponse('Learning content published', item))
})

export default router
