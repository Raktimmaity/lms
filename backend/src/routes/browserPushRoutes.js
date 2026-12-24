import { Router } from 'express'
import { z } from 'zod'
import Student from '../models/Student.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockOrganization, lockWorkspaceOrganization, transaction } from '../utils/management.js'
import { parse } from '../utils/validation.js'
import { isPushEndpoint, webPushConfig } from '../utils/webPushConfig.js'
import { sendBrowserNotification } from '../utils/studentWebPush.js'

const router = Router()
const endpointBody = z.strictObject({ endpoint: z.string().max(2048).refine(isPushEndpoint, 'Push provider is unsupported.') })
const subscriptionBody = endpointBody.extend({
  keys: z.strictObject({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
})

router.get('/push', (_req, res) => {
  res.json(new ApiResponse('Web Push settings retrieved', { publicKey: webPushConfig()?.publicKey ?? null }))
})

router.post('/push/status', async (req, res) => {
  const { endpoint } = parse(endpointBody, req.body)
  const enabled = Boolean(await StudentPushSubscription.exists({ ...req.notificationScope, endpoint }))
  res.json(new ApiResponse('Web Push status retrieved', { enabled }))
})

router.put('/push', async (req, res) => {
  if (!webPushConfig()) throw new ApiError(503, 'Browser push has not been configured.')
  const { endpoint, keys } = parse(subscriptionBody, req.body)
  const { organizationId, studentId, teacherId } = req.notificationScope
  await transaction(async (session) => {
    if (teacherId) await lockWorkspaceOrganization(organizationId, teacherId, session)
    else await lockOrganization(organizationId, session)
    if (studentId && !(await Student.exists({ _id: studentId, organizationId, status: 'ACTIVE' }).session(session))) {
      throw new ApiError(403, 'Your student account is unavailable.')
    }
    await StudentPushSubscription.updateOne({ endpoint }, {
      $set: { ...req.notificationScope, keys, enabledAt: new Date() },
      $unset: teacherId ? { studentId: 1 } : { teacherId: 1 },
    }, { session, upsert: true, runValidators: true })
  })
  res.json(new ApiResponse('Browser notifications enabled'))
})

router.delete('/push', async (req, res) => {
  const { endpoint } = parse(endpointBody, req.body)
  await StudentPushSubscription.deleteOne({ ...req.notificationScope, endpoint })
  res.json(new ApiResponse('Browser notifications disabled'))
})

router.post('/push/test', async (req, res) => {
  const vapidDetails = webPushConfig()
  if (!vapidDetails) throw new ApiError(503, 'Browser push has not been configured.')
  const { endpoint } = parse(endpointBody, req.body)
  const filter = { ...req.notificationScope, endpoint }
  const subscription = await StudentPushSubscription.findOne(filter).select('endpoint keys enabledAt').lean()
  if (!subscription) throw new ApiError(404, 'Enable browser notifications on this device first.')

  try {
    await sendBrowserNotification(subscription, {
      title: 'System notification test',
      organizationId: String(req.loginOrganization._id),
      organizationName: req.loginOrganization.name,
      ...(req.notificationScope.teacherId && { audience: 'teacher' }),
    }, { vapidDetails, TTL: 60 })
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

export default router
