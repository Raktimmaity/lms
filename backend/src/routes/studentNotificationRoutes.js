import { Router } from 'express'
import { z } from 'zod'
import Student from '../models/Student.js'
import StudentNotification, { notificationViews } from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockOrganization, transaction } from '../utils/management.js'
import { objectId, paginate, paging, parse } from '../utils/validation.js'
import { isPushEndpoint, webPushConfig } from '../utils/webPushConfig.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { sendBrowserNotification } from '../utils/studentWebPush.js'

const router = Router()
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const endpointBody = z.strictObject({ endpoint: z.string().max(2048).refine(isPushEndpoint, 'Push provider is unsupported.') })
const subscriptionBody = endpointBody.extend({
  keys: z.strictObject({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
})

router.use('/notifications', async (req, _res, next) => {
  const organizationId = req.loginOrganization._id
  const student = await Student.findOne({
    organizationId, userId: req.user._id, status: { $nin: ['BLOCKED', 'DELETED'] },
  }).select('_id').lean()
  if (!student) throw new ApiError(403, 'Your student account is unavailable.')
  req.notificationScope = { organizationId, studentId: student._id }
  next()
})

router.get('/notifications', async (req, res) => {
  const page = parse(pageQuery, req.query)
  const { classes } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const scope = {
    ...req.notificationScope,
    $or: [{ batchId: null }, { batchId: { $in: classes.map(({ _id }) => _id) } }],
  }
  const [notifications, counts] = await Promise.all([
    paginate(StudentNotification, scope, page, 'title detail view readAt createdAt'),
    StudentNotification.aggregate([
      { $match: { ...scope, readAt: null } },
      { $group: { _id: '$view', count: { $sum: 1 } } },
    ]),
  ])
  const unreadByView = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]))
  const unread = counts.reduce((total, { count }) => total + count, 0)
  res.json(new ApiResponse('Notifications retrieved', { ...notifications, unread, unreadByView }))
})

router.get('/notifications/push', (_req, res) => {
  res.json(new ApiResponse('Web Push settings retrieved', { publicKey: webPushConfig()?.publicKey ?? null }))
})

router.post('/notifications/push/status', async (req, res) => {
  const { endpoint } = parse(endpointBody, req.body)
  const enabled = Boolean(await StudentPushSubscription.exists({ ...req.notificationScope, endpoint }))
  res.json(new ApiResponse('Web Push status retrieved', { enabled }))
})

router.put('/notifications/push', async (req, res) => {
  if (!webPushConfig()) throw new ApiError(503, 'Browser push has not been configured.')
  const { endpoint, keys } = parse(subscriptionBody, req.body)
  const { organizationId, studentId } = req.notificationScope
  await transaction(async (session) => {
    await lockOrganization(organizationId, session)
    if (!(await Student.exists({ _id: studentId, organizationId, status: 'ACTIVE' }).session(session))) {
      throw new ApiError(403, 'Your student account is unavailable.')
    }
    await StudentPushSubscription.updateOne({ endpoint }, {
      $set: { organizationId, studentId, keys, enabledAt: new Date() },
    }, { session, upsert: true, runValidators: true })
  })
  res.json(new ApiResponse('Browser notifications enabled'))
})

router.delete('/notifications/push', async (req, res) => {
  const { endpoint } = parse(endpointBody, req.body)
  await StudentPushSubscription.deleteOne({ ...req.notificationScope, endpoint })
  res.json(new ApiResponse('Browser notifications disabled'))
})

router.post('/notifications/push/test', async (req, res) => {
  const vapidDetails = webPushConfig()
  if (!vapidDetails) throw new ApiError(503, 'Browser push has not been configured.')
  const { endpoint } = parse(endpointBody, req.body)
  const filter = { ...req.notificationScope, endpoint }
  const subscription = await StudentPushSubscription.findOne(filter).select('endpoint keys enabledAt').lean()
  if (!subscription) throw new ApiError(404, 'Enable browser notifications on this device first.')

  try {
    await sendBrowserNotification(subscription, { title: 'Lexora Web Push test' }, { vapidDetails, TTL: 60 })
  } catch (error) {
    if (error.statusCode === 404 || error.statusCode === 410) {
      await StudentPushSubscription.deleteOne({ ...filter, _id: subscription._id, enabledAt: subscription.enabledAt })
      throw new ApiError(409, 'This browser subscription expired. Turn notifications off and enable them again.')
    }
    if (error.statusCode === 401 || error.statusCode === 403) {
      throw new ApiError(409, 'The push provider rejected this subscription. Reconnect browser notifications and send another test.')
    }
    throw new ApiError(502, 'The push provider could not accept the test notification. Try again in a moment.')
  }
  res.json(new ApiResponse('The push provider accepted the test notification.'))
})

router.patch('/notifications/read-all', async (req, res) => {
  await StudentNotification.updateMany({ ...req.notificationScope, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Notifications marked as read'))
})

router.patch('/notifications/views/:view/read', async (req, res) => {
  const view = parse(z.enum(notificationViews), req.params.view)
  await StudentNotification.updateMany({ ...req.notificationScope, view, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Section notifications marked as read'))
})

router.patch('/notifications/:id/read', async (req, res) => {
  const _id = parse(objectId, req.params.id)
  await StudentNotification.updateOne({ ...req.notificationScope, _id, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Notification marked as read'))
})

export default router
