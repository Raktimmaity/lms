import { Router } from 'express'
import { z } from 'zod'
import { cacheDashboardRead, cacheRead } from '../middleware/readCache.js'
import Batch from '../models/Batch.js'
import PrivateRoomParticipant from '../models/PrivateRoomParticipant.js'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import Student from '../models/Student.js'
import Homework from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import { homeworkProgress } from '../utils/homeworkProgress.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import StudyResource from '../models/StudyResource.js'
import User, { statuses } from '../models/User.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { email, name, objectId, paginate, parse, paging, primarySubject } from '../utils/validation.js'
import { summarizeUpcomingClasses } from '../utils/upcomingClasses.js'
import { attachUpcomingPlans, lessonClock } from '../utils/lessonSchedule.js'
import { addScheduleDays, classChanges, dayMinutes, scheduleWindow } from '../utils/classSchedule.js'
import classScheduleRoutes from './classScheduleRoutes.js'
import { organizationFeeTotals } from '../utils/feeTotals.js'
import { billingMonth } from '../utils/feeCalendar.js'
import { attachBatchParticipantCounts, batchAccessFields, batchCategories, batchCategoryFilter, batchStatusFilter, effectiveBatchStatus } from '../utils/batchAccess.js'
import { batchAccessRoutes } from './batchAccessRoutes.js'
import { batchCounts, createWorkspaceBatch, saveBatch, updateWorkspaceBatch } from './batchRoutes.js'
import workspaceStudentRoutes from './workspaceStudentRoutes.js'
import workspaceLearningRoutes from './workspaceLearningRoutes.js'
import workspaceLessonPlanRoutes from './workspaceLessonPlanRoutes.js'
import workspaceHomeworkRoutes from './workspaceHomeworkRoutes.js'
import workspaceClassTypeRoutes from './workspaceClassTypeRoutes.js'
import { teacherDoubtRoutes } from './lessonDoubtRoutes.js'
import teacherNotificationRoutes from './teacherNotificationRoutes.js'
import { lockWorkspace, lockWorkspaceOrganization, transaction } from '../utils/management.js'
import { logoDataUrl, readLogoUpload } from '../utils/organizationLogo.js'
import { clearLoginBranding } from '../utils/loginBranding.js'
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

router.use('/workspaces/:organizationId', (req, _res, next) => {
  const organizationId = parse(objectId, req.params.organizationId)
  // Session authentication already checks active organization membership and teacher ownership.
  const organization = req.loginOrganization
  if (!organization._id.equals(organizationId)) throw new ApiError(403, 'This organization is unavailable to your account.')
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
  const [batches, active, totalStudents, fees, assignments, counts] = await Promise.all([
    summary ? undefined : paginate(Batch, { ...filter, ...batchStatusFilter(batchStatus), ...(batchType && batchCategoryFilter(batchType)) }, page,
      dashboardBatchFields),
    Batch.find({ ...filter, status: 'ACTIVE', batchType: { $ne: 'private' } }).select(batchAccessFields).lean(),
    Student.countDocuments({ ...filter, status: { $ne: 'DELETED' } }),
    organizationFeeTotals(req.organizationId),
    Homework.find({ ...filter, deletedAt: null, type: { $ne: 'class-test' } }).select('batchId').lean(),
    summary ? undefined : batchCounts({ ...filter, ...batchStatusFilter(batchStatus) }),
  ])
  const roster = new Map(assignments.map(({ batchId }) => [String(batchId), new Set()]))
  const [, submissions] = await Promise.all([
    attachBatchParticipantCounts(active.filter(batch => roster.has(String(batch._id))), (batchId, studentId) => {
      roster.get(String(batchId)).add(String(studentId))
    }),
    assignments.length ? HomeworkSubmission.find({ ...filter, homeworkId: { $in: assignments.map(item => item._id) } })
      .select('homeworkId studentId -_id').lean() : [],
  ])
  const progress = homeworkProgress(assignments, roster, submissions)
  if (batches) for (const item of batches.items) item.status = effectiveBatchStatus(item)
  if (includeRosterCounts) await attachBatchParticipantCounts(batches.items)
  const scheduleNow = new Date()
  const { date } = lessonClock(scheduleNow)
  const days = allUpcoming ? scheduleWindow : 7
  const changes = await classChanges(req.organizationId, active.map(({ _id }) => _id), date, addScheduleDays(date, days))
  const upcoming = await attachUpcomingPlans(req.organizationId, summarizeUpcomingClasses(active, scheduleNow, Infinity, changes, days))
  const upcomingClasses = upcoming.upcomingClasses.filter((slot) => !slot.lessonPlan?.completedAt)
  upcoming.upcomingCount = upcomingClasses.filter(({ delay }) => delay < 7 * dayMinutes).length
  upcoming.upcomingSpecial = upcomingClasses.find(({ type }) => type === 'GRAMMAR_SPECIAL') ?? null
  upcoming.upcomingClasses = allUpcoming ? upcomingClasses : upcomingClasses.slice(0, 3)
  res.json(new ApiResponse('Organization dashboard retrieved', {
    batches, counts, activeBatches: active.length, totalStudents, totalHomework: assignments.length, homeworkProgress: progress, ...fees, ...upcoming,
  }))
})

router.use('/workspaces/:organizationId', teacherNotificationRoutes)

router.use('/workspaces/:organizationId', (req, res, next) => {
  if (/^\/student-progress(?:\/|$)/.test(req.path)) {
    res.set('Cache-Control', 'private, no-store')
    const cache = /^\/student-progress(?:\/classes)?\/?$/.test(req.path) ? cacheDashboardRead : cacheRead
    return cache(req, res, next)
  }
  const cachedWorkspaceRead = /^\/(batches|class-types|grades)(\/|$)/.test(req.path)
    || /^\/(students|class-options|doubts|study-feedback(?:\/classes)?|homework(?:\/(?:classes|[a-f\d]{24}\/submissions))?)\/?$/i.test(req.path)
  const cache = cachedWorkspaceRead ? cacheDashboardRead : cacheRead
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
router.use('/workspaces/:organizationId', classScheduleRoutes)
router.use('/workspaces/:organizationId', workspaceHomeworkRoutes)
router.use('/workspaces/:organizationId', workspaceClassTypeRoutes)
router.use('/workspaces/:organizationId', teacherDoubtRoutes)

router.patch('/workspaces/:organizationId/profile', readLogoUpload, async (req, res) => {
  const { organizationName, teacherName, email: teacherEmail, primarySubject: subject } = parse(z.strictObject({
    organizationName: name,
    teacherName: name,
    email: z.string().trim().pipe(z.union([email, z.literal('')])),
    primarySubject,
  }), req.body)

  const uploadedLogo = req.file ? logoDataUrl(req.file) : undefined

  const { teacher, organization } = await transaction(async (session) => {
    const organization = await lockWorkspaceOrganization(req.organizationId, req.user._id, session)
    organization.name = organizationName
    organization.primarySubject = subject
    if (uploadedLogo) organization.uploadedLogo = uploadedLogo
    if (organization.teacherAccountId?.equals(req.user._id)) organization.contactPerson = teacherName
    await organization.save({ session })

    const teacher = await User.findOneAndUpdate(
      { _id: req.user._id, role: 'TEACHER', status: 'ACTIVE' },
      { name: teacherName, email: teacherEmail },
      { session, returnDocument: 'after', runValidators: true },
    ).select('name email')
    if (!teacher) throw new ApiError(403, 'Teacher account unavailable.')
    return { teacher, organization }
  })

  clearLoginBranding(organization.organizationCode)
  res.json(new ApiResponse('Teacher profile updated', {
    teacher,
    workspace: {
      _id: organization._id,
      name: organization.name,
      primarySubject: organization.primarySubject,
      ...(uploadedLogo && { logo: uploadedLogo }),
      ...(organization.teacherAccountId && { contactPerson: organization.contactPerson, teacherContactName: organization.contactPerson }),
    },
  }))
})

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
