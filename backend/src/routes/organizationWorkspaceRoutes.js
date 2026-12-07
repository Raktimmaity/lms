import { Router } from 'express'
import { z } from 'zod'
import { requireOrganizationAccess } from '../middleware/auth.js'
import Batch from '../models/Batch.js'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import Student from '../models/Student.js'
import { statuses } from '../models/User.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { objectId, paginate, parse, paging } from '../utils/validation.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'
import { organizationFeeTotals } from '../utils/feeTotals.js'
import { createWorkspaceBatch, saveBatch } from './batchRoutes.js'
import workspaceStudentRoutes from './workspaceStudentRoutes.js'
import workspaceLearningRoutes from './workspaceLearningRoutes.js'

const router = Router()
const fields = 'name organizationCode type logo description contactPerson email mobile address'
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })

router.get('/workspaces', async (req, res) => {
  const membershipIds = await Membership.distinct('organizationId', { userId: req.user._id, status: 'ACTIVE' })
  const dedicated = await Organization.findOne({ teacherAccountId: req.user._id }).select('_id').lean()
  const organizations = await Organization.find({
    _id: { $in: membershipIds },
    status: 'ACTIVE',
    ...(dedicated
      ? { teacherAccountId: req.user._id }
      : { teacherAccountId: { $exists: false } }),
  }).select(fields).sort({ name: 1 }).lean()

  res.json(new ApiResponse('Organization workspaces retrieved', organizations))
})

router.use('/workspaces/:organizationId', async (req, _res, next) => {
  const organizationId = parse(objectId, req.params.organizationId)
  const organization = await requireOrganizationAccess(req.user, organizationId)
  const owned = await Organization.exists({ teacherAccountId: req.user._id, _id: { $ne: organizationId } })
  if (owned || (organization.teacherAccountId && !organization.teacherAccountId.equals(req.user._id))) {
    throw new ApiError(403, 'This organization is unavailable to your account.')
  }
  req.organizationId = organization._id
  next()
})

router.use('/workspaces/:organizationId', workspaceStudentRoutes)
router.use('/workspaces/:organizationId', workspaceLearningRoutes)

router.get('/workspaces/:organizationId/dashboard', async (req, res) => {
  const paging = parse(pageQuery, req.query)
  const filter = { organizationId: req.organizationId }
  const [batches, active, totalStudents, fees] = await Promise.all([
    paginate(Batch, filter, paging, 'name batchCode type status schedule className maxStudents monthlyFee'),
    Batch.find({ ...filter, status: 'ACTIVE' }).select('name type className schedule').lean(),
    Student.countDocuments({ ...filter, status: { $ne: 'DELETED' } }),
    organizationFeeTotals(req.organizationId),
  ])
  res.json(new ApiResponse('Organization dashboard retrieved', {
    batches, activeBatches: active.length, totalStudents, ...fees, ...summarizeUpcomingClasses(active),
  }))
})

router.post('/workspaces/:organizationId/batches', async (req, res) => {
  const batch = await createWorkspaceBatch(req.body, {
    organizationId: req.organizationId,
    userId: req.user._id,
  })
  res.status(201).json(new ApiResponse('Class created', batch))
})

router.patch('/workspaces/:organizationId/batches/:id/status', async (req, res) => {
  const changes = parse(z.strictObject({ status: z.enum(statuses) }), req.body)
  const batch = await saveBatch(parse(objectId, req.params.id), changes, undefined, {
    organizationId: req.organizationId,
    userId: req.user._id,
  })
  res.json(new ApiResponse('Batch status updated', batch))
})

export default router
