import DeviceSession from '../models/DeviceSession.js'
import { nativePushConfigured, nativePushScope, sendNativePush } from './nativePush.js'
import { sendNotification } from 'web-push'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import User from '../models/User.js'
import { canSignInToOrganization } from '../middleware/auth.js'
import { hasUnpaidFees } from './feeReminders.js'
import { canSendReminder } from './studentReminders.js'
import { studentWorkspace } from './studentWorkspace.js'
import { isPushEndpoint, webPushConfig } from './webPushConfig.js'

const maxAge = 24 * 60 * 60 * 1000

export function sendBrowserNotification({ endpoint, keys }, payload, options) {
  return sendNotification({ endpoint, keys }, JSON.stringify(payload), {
    ...options, urgency: 'high', timeout: 8000,
  })
}

async function deliver(notification, vapidDetails) {
  const { _id, organizationId, studentId, teacherId, title, createdAt, readAt } = notification
  const expiresAt = Math.min(createdAt.getTime() + maxAge, notification.reminderEndsAt?.getTime() ?? Infinity)
  if (readAt || expiresAt <= Date.now()) return false
  const scope = { organizationId, ...(teacherId ? { teacherId } : { studentId }) }
  const nativeScope = nativePushScope(notification, createdAt)
  const [organization, recipient, subscriptions, devices] = await Promise.all([
    Organization.findOne({ _id: organizationId, status: 'ACTIVE' }).select('name teacherAccountId').lean(),
    teacherId ? User.findOne({ _id: teacherId, role: 'TEACHER', status: 'ACTIVE' }).select('role status').lean()
      : Student.findOne({ _id: studentId, organizationId, status: 'ACTIVE', userId: { $ne: null } }).select('userId').lean(),
    vapidDetails ? StudentPushSubscription.find({ ...scope, enabledAt: { $lte: createdAt } }).select('endpoint keys enabledAt').lean() : [],
    vapidDetails ? [] : DeviceSession.find(nativeScope).select('version +nativePush').lean(),
  ])
  if (!organization || !recipient || (!subscriptions.length && !devices.length)) return false
  if (teacherId && !(await canSignInToOrganization(recipient, organization))) return false
  if (notification.reminderKey?.startsWith('fees/')) {
    if (!(await hasUnpaidFees(organizationId, studentId))) return false
  } else if (!teacherId && (notification.batchId || notification.reminderKey)) {
    const { classes } = await studentWorkspace(recipient.userId, null, organizationId)
    if (notification.batchId && !classes.some(({ _id }) => _id.equals(notification.batchId))) return false
    if (notification.reminderKey && !(await canSendReminder(notification, classes))) return false
  }

  const payload = {
    id: String(_id), title, organizationId: String(organizationId), organizationName: organization.name,
    ...(teacherId && { audience: 'teacher' }),
    ...((notification.reminderKey || notification.scheduleChange) && notification.detail && { detail: notification.detail.slice(0, 240) }),
  }
  if (!vapidDetails) {
    const results = await Promise.all(devices.map((device) =>
      sendNativePush(device, nativeScope, teacherId ?? recipient.userId, payload, expiresAt)))
    return results.some(Boolean)
  }
  const results = await Promise.all(subscriptions.map(async ({ _id: subscriptionId, endpoint, keys, enabledAt }) => {
    const remaining = expiresAt - Date.now()
    if (!isPushEndpoint(endpoint) || remaining <= 0) return false
    try {
      await sendBrowserNotification({ endpoint, keys }, payload, {
        vapidDetails, TTL: Math.max(1, Math.ceil(remaining / 1000)),
        topic: String(_id),
      })
      return false
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await StudentPushSubscription.deleteOne({ ...scope, _id: subscriptionId, enabledAt })
      }
      if (error.statusCode === 401 || error.statusCode === 403) {
        console.warn('Web Push provider rejected the subscription or VAPID credentials.', error.statusCode)
      }
      return error.statusCode === undefined || error.statusCode === 429 || error.statusCode >= 500
    }
  }))
  return results.some(Boolean)
}

export function startStudentWebPush() {
  const vapidDetails = webPushConfig()
  const stops = [
    vapidDetails && startDeliveryQueue('push', vapidDetails),
    nativePushConfigured() && startDeliveryQueue('nativePush', null),
  ].filter(Boolean)
  return async () => { await Promise.all(stops.map((stop) => stop())) }
}

function startDeliveryQueue(queue, vapidDetails) {
  const nextAt = queue + 'NextAt'
  const attempts = queue + 'Attempts'
  let stopped = false
  let running

  async function sendBatch() {
    for (let sent = 0; sent < 10 && !stopped; sent++) {
      const now = new Date()
      const lease = new Date(now.getTime() + 60_000)
      const notification = await StudentNotification.findOneAndUpdate({ [nextAt]: { $lte: now } }, {
        $set: { [nextAt]: lease }, $inc: { [attempts]: 1 },
      }, { sort: { [nextAt]: 1, _id: 1 }, returnDocument: 'after', timestamps: false }).lean()
      if (!notification) return
      const retry = notification[attempts] <= 5 && await deliver(notification, vapidDetails)
      const next = retry
        ? { $set: { [nextAt]: new Date(Date.now() + 60_000 * 2 ** (notification[attempts] - 1)) } }
        : { $unset: { [nextAt]: '', [attempts]: '' } }
      await StudentNotification.updateOne({ _id: notification._id, [nextAt]: lease }, next, { timestamps: false })
    }
  }

  function poll() {
    if (running || stopped) return
    running = Promise.allSettled(Array.from({ length: 4 }, sendBatch)).then((results) => {
      if (results.some(({ status }) => status === 'rejected')) {
        console.warn('Web Push delivery could not complete. Pending notifications will retry.')
      }
    }).finally(() => { running = null })
  }

  poll()
  const timer = setInterval(poll, 2_000).unref()
  return async () => {
    stopped = true
    clearInterval(timer)
    await running
  }
}
