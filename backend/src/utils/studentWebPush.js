import { sendNotification } from 'web-push'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import { studentWorkspace } from './studentWorkspace.js'
import { isPushEndpoint, webPushConfig } from './webPushConfig.js'

const maxAge = 24 * 60 * 60 * 1000

export function sendBrowserNotification({ endpoint, keys }, payload, options) {
  return sendNotification({ endpoint, keys }, JSON.stringify(payload), {
    ...options, urgency: 'normal', timeout: 8000,
  })
}

async function deliver(notification, vapidDetails) {
  const { _id, organizationId, studentId, title, createdAt, readAt } = notification
  const age = Date.now() - createdAt.getTime()
  if (readAt || age >= maxAge) return false
  const scope = { organizationId, studentId }
  const [organization, student, subscriptions] = await Promise.all([
    Organization.exists({ _id: organizationId, status: 'ACTIVE' }),
    Student.findOne({ _id: studentId, organizationId, status: 'ACTIVE', userId: { $ne: null } }).select('userId').lean(),
    StudentPushSubscription.find({ ...scope, enabledAt: { $lte: createdAt } }).select('endpoint keys enabledAt').lean(),
  ])
  if (!organization || !student || !subscriptions.length) return false
  if (notification.batchId) {
    const { classes } = await studentWorkspace(student.userId, null, organizationId)
    if (!classes.some(({ _id }) => _id.equals(notification.batchId))) return false
  }

  const payload = { id: String(_id), title }
  const results = await Promise.all(subscriptions.map(async ({ _id: subscriptionId, endpoint, keys, enabledAt }) => {
    if (!isPushEndpoint(endpoint)) return false
    try {
      await sendBrowserNotification({ endpoint, keys }, payload, {
        vapidDetails, TTL: Math.max(1, Math.ceil((maxAge - age) / 1000)),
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
  if (!vapidDetails) return async () => {}
  let stopped = false
  let running

  async function sendBatch() {
    for (let sent = 0; sent < 10 && !stopped; sent++) {
      const now = new Date()
      const lease = new Date(now.getTime() + 60_000)
      const notification = await StudentNotification.findOneAndUpdate({ pushNextAt: { $lte: now } }, {
        $set: { pushNextAt: lease }, $inc: { pushAttempts: 1 },
      }, { sort: { pushNextAt: 1, _id: 1 }, returnDocument: 'after', timestamps: false }).lean()
      if (!notification) return
      const retry = notification.pushAttempts <= 5 && await deliver(notification, vapidDetails)
      const next = retry
        ? { $set: { pushNextAt: new Date(Date.now() + 60_000 * 2 ** (notification.pushAttempts - 1)) } }
        : { $unset: { pushNextAt: '', pushAttempts: '' } }
      await StudentNotification.updateOne({ _id: notification._id, pushNextAt: lease }, next, { timestamps: false })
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
