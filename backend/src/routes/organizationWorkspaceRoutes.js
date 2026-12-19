import { Router } from 'express'
import { z } from 'zod'
import { requireOrganizationAccess } from '../middleware/auth.js'
import { cacheDashboardRead, cacheRead } from '../middleware/readCache.js'
import Batch from '../models/Batch.js'
import PrivateRoomParticipant from '../models/PrivateRoomParticipant.js'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import Student from '../models/Student.js'
import Homework from '../models/Homework.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import StudyResource from '../models/StudyResource.js'
import { statuses } from '../models/User.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { objectId, paginate, parse, paging, primarySubject } from '../utils/validation.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'
import { attachUpcomingPlans } from '../utils/lessonSchedule.js'
import { organizationFeeTotals } from '../utils/feeTotals.js'
import { billingMonth } from '../utils/feeCalendar.js'
import { attachBatchParticipantCounts, batchCategories, batchCategoryFilter, batchStatusFilter, effectiveBatchStatus } from '../utils/batchAccess.js'
import { batchAccessRoutes } from './batchAccessRoutes.js'
import { batchCounts, createWorkspaceBatch, saveBatch, updateWorkspaceBatch } from './batchRoutes.js'
import workspaceStudentRoutes from './workspaceStudentRoutes.js'
import workspaceLearningRoutes from './workspaceLearningRoutes.js'
import workspaceLessonPlanRoutes from './workspaceLessonPlanRoutes.js'
import workspaceHomeworkRoutes from './workspaceHomeworkRoutes.js'
import workspaceClassTypeRoutes from './workspaceClassTypeRoutes.js'
import { teacherDoubtRoutes } from './lessonDoubtRoutes.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { publicOrganizationPhone } from '../utils/phoneProtection.js'

const router = Router()
const fields = 'name organizationCode type logo description contactPerson email mobile address primarySubject'
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const dashboardQuery = pageQuery.extend({
  batchStatus: z.literal('ACTIVE').optional(),
  allUpcoming: z.literal('true').optional(),
  summaryOnly: z.literal('true').optional(),
  batchType: z.enum(batchCategories).optional(),
  includeRosterCounts: z.literal('true').optional(),
})

router.get('/workspaces', cacheDashboardRead, async (req, res) => {
  const membershipIds = await Membership.distinct('organizationId', {
    userId: req.user._id, status: 'ACTIVE', organizationId: req.loginOrganization._id,
  })
  const dedicated = await Organization.findOne({ teacherAccountId: req.user._id }).select('_id').lean()
  const organizations = await Organization.find({
    _id: { $in: membershipIds },
    status: 'ACTIVE',
    ...(dedicated
      ? { teacherAccountId: req.user._id }
      : { teacherAccountId: { $exists: false } }),
  }).select(`${fields} uploadedLogo`).sort({ name: 1 }).lean()

  res.json(new ApiResponse('Organization workspaces retrieved', organizations.map(({ uploadedLogo, ...organization }) =>
    publicOrganizationPhone({
      ...organization,
      logo: uploadedLogo || organization.logo,
      ...(dedicated && { teacherContactName: organization.contactPerson }),
    }))))
})

router.use('/workspaces/:organizationId', async (req, _res, next) => {
  const organizationId = parse(objectId, req.params.organizationId)
  if (!req.loginOrganization._id.equals(organizationId)) throw new ApiError(403, 'This organization is unavailable to your account.')
  const organization = await requireOrganizationAccess(req.user, organizationId)
  const owned = await Organization.exists({ teacherAccountId: req.user._id, _id: { $ne: organizationId } })
  if (owned || (organization.teacherAccountId && !organization.teacherAccountId.equals(req.user._id))) {
    throw new ApiError(403, 'This organization is unavailable to your account.')
  }
  req.organizationId = organization._id
  req.hiddenBuiltInClassTypes = organization.hiddenBuiltInClassTypes ?? []
  req.builtInLabels = organization.builtInLabels
  next()
})

const dashboardBatchFields = 'organizationId name batchCode type status schedule className maxStudents monthlyFee eligibleClasses studentAccess classTypeId classTypeName batchType accessPolicy privateRoom.schoolName privateRoom.className privateRoom.section privateRoom.maxParticipants privateRoom.enrollmentStatus privateRoom.enrollmentExpiresAt privateRoom.roomExpiresAt'

router.get('/workspaces/:organizationId/dashboard', cacheDashboardRead, async (req, res) => {
  const { batchStatus, allUpcoming, batchType, includeRosterCounts, summaryOnly, ...page } = parse(dashboardQuery, req.query)
  const summary = summaryOnly && !includeRosterCounts
  const filter = { organizationId: req.organizationId }
  const [batches, active, totalStudents, fees, totalHomework, counts] = await Promise.all([
    summary ? undefined : paginate(Batch, { ...filter, ...batchStatusFilter(batchStatus), ...(batchType && batchCategoryFilter(batchType)) }, page,
      dashboardBatchFields),
    Batch.find({ ...filter, status: 'ACTIVE', batchType: { $ne: 'private' } }).select('name type batchType className classTypeName schedule').lean(),
    Student.countDocuments({ ...filter, status: { $ne: 'DELETED' } }),
    organizationFeeTotals(req.organizationId),
    Homework.countDocuments({ ...filter, deletedAt: null, type: { $ne: 'class-test' } }),
    summary ? undefined : batchCounts({ ...filter, ...batchStatusFilter(batchStatus) }),
  ])
  if (batches) for (const item of batches.items) item.status = effectiveBatchStatus(item)
  if (includeRosterCounts) await attachBatchParticipantCounts(batches.items)
  const upcoming = await attachUpcomingPlans(req.organizationId, summarizeUpcomingClasses(active, new Date(), Infinity))
  const upcomingClasses = upcoming.upcomingClasses.filter((slot) => !slot.lessonPlan?.completedAt)
  upcoming.upcomingCount = upcomingClasses.length
  upcoming.upcomingSpecial = upcomingClasses.find(({ type }) => type === 'GRAMMAR_SPECIAL') ?? null
  upcoming.upcomingClasses = allUpcoming ? upcomingClasses : upcomingClasses.slice(0, 3)
  res.json(new ApiResponse('Organization dashboard retrieved', {
    batches, counts, activeBatches: active.length, totalStudents, totalHomework, ...fees, ...upcoming,
  }))
})

router.use('/workspaces/:organizationId', (req, res, next) => {
  const cache = /^\/(batches|class-types|grades)(\/|$)/.test(req.path) ? cacheDashboardRead : cacheRead
  return cache(req, res, next)
})

const gradeSelection = z.strictObject({
  grades: z.array(z.string().trim().min(1).max(80).transform((grade) => grade.replace(/\s+/gu, ' ')))
    .refine((grades) => new Set(grades.map((grade) => grade.normalize('NFKC').toLowerCase())).size === grades.length,
      'Each class can only be added once.'),
})

router.get('/workspaces/:organizationId/grades', async (req, res) => {
  const membership = await Membership.findOne({
    organizationId: req.organizationId, userId: req.user._id, status: 'ACTIVE',
  }).select('+grades').lean()
  if (!membership) throw new ApiError(403, 'This organization is unavailable to your account.')
  res.json(new ApiResponse('Classes retrieved', membership.grades ?? []))
})

router.put('/workspaces/:organizationId/grades', async (req, res) => {
  const { grades } = parse(gradeSelection, req.body)
  const result = await Membership.updateOne({
    organizationId: req.organizationId, userId: req.user._id, status: 'ACTIVE',
  }, { $set: { grades } })
  if (!result.matchedCount) throw new ApiError(403, 'This organization is unavailable to your account.')
  res.json(new ApiResponse('Classes saved', grades))
})

router.use('/workspaces/:organizationId/batches', batchAccessRoutes(true))
router.use('/workspaces/:organizationId', workspaceStudentRoutes)
router.use('/workspaces/:organizationId', workspaceLearningRoutes)
router.use('/workspaces/:organizationId', workspaceLessonPlanRoutes)
router.use('/workspaces/:organizationId', workspaceHomeworkRoutes)
router.use('/workspaces/:organizationId', workspaceClassTypeRoutes)
router.use('/workspaces/:organizationId', teacherDoubtRoutes)

router.patch('/workspaces/:organizationId/settings', async (req, res) => {
  const changes = parse(z.strictObject({ primarySubject }), req.body)
  const organization = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    return Organization.findByIdAndUpdate(organizationId, changes, {
      session, returnDocument: 'after', runValidators: true,
    }).select(fields)
  })
  res.json(new ApiResponse('Primary subject updated', organization))
})

router.get('/workspaces/:organizationId/monthly-collection', async (req, res) => {
  const page = parse(pageQuery, req.query)
  const organizationId = req.organizationId
  const collectionMonth = billingMonth()
  const results = await paginate(FeePayment, { organizationId, collectionMonth }, page,
    'enrollmentId billingMonth amountPaise paidAt')
  await FeePayment.populate(results.items, {
    path: 'enrollmentId', match: { organizationId }, select: 'studentId',
    populate: { path: 'studentId', match: { organizationId }, select: 'name' },
  })
  res.json(new ApiResponse('Monthly collection retrieved', {
    ...results, collectionMonth,
    items: results.items.map(({ enrollmentId, ...payment }) => ({ ...payment, studentName: enrollmentId?.studentId?.name })),
  }))
})

router.post('/workspaces/:organizationId/batches', async (req, res) => {
  const batch = await createWorkspaceBatch(req.body, {
    organizationId: req.organizationId,
    userId: req.user._id,
  })
  res.status(201).json(new ApiResponse('Class created', batch))
})

router.get('/workspaces/:organizationId/batches/:id', async (req, res) => {
  const batch = await Batch.findOne({ _id: parse(objectId, req.params.id), organizationId: req.organizationId })
    .select(dashboardBatchFields).lean()
  if (!batch) throw new ApiError(404, 'Class not found.')
  batch.status = effectiveBatchStatus(batch)
  if (batch.batchType === 'private') {
    batch.uniqueParticipantCount = await PrivateRoomParticipant.countDocuments({ organizationId: req.organizationId, batchId: batch._id })
  } else {
    await attachBatchParticipantCounts([batch])
  }
  res.json(new ApiResponse('Class retrieved', batch))
})

router.patch('/workspaces/:organizationId/batches/:id', async (req, res) => {
  const batch = await updateWorkspaceBatch(parse(objectId, req.params.id), req.body, {
    organizationId: req.organizationId,
    userId: req.user._id,
  })
  res.json(new ApiResponse('Class updated', batch))
})

router.patch('/workspaces/:organizationId/batches/:id/status', async (req, res) => {
  const changes = parse(z.strictObject({ status: z.enum(statuses) }), req.body)
  const batch = await saveBatch(parse(objectId, req.params.id), changes, undefined, {
    organizationId: req.organizationId,
    userId: req.user._id,
  })
  res.json(new ApiResponse('Batch status updated', batch))
})

router.delete('/workspaces/:organizationId/batches/:id', async (req, res) => {
  const batchId = parse(objectId, req.params.id)
  await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const filter = { organizationId, batchId }
    const batch = await Batch.findOneAndDelete({ organizationId, _id: batchId }).session(session)
    if (!batch) throw new ApiError(404, 'Class not found.')

    const now = new Date()
    await Enrollment.updateMany(filter, [{
      $set: { batchName: { $literal: batch.name }, billingEndedBefore: { $ifNull: ['$billingEndedBefore', billingMonth(now)] } },
    }], { session, updatePipeline: true })
    await Homework.updateMany({ ...filter, deletedAt: null }, { $set: { deletedAt: now } }, { session })
    await StudyResource.updateMany({ ...filter, archivedAt: null }, { $set: { archivedAt: now } }, { session })
    if (batch.batchType === 'private') await PrivateRoomParticipant.deleteMany(filter, { session })
  })
  res.json(new ApiResponse('Class permanently deleted'))
})

export default router
