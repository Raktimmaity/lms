import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import StudentNotification from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import { classStudentIds } from './studentWorkspace.js'
import { webPushConfig } from './webPushConfig.js'

export async function recordStudentNotification({ organizationId, batchId, studentId, studentIds, ...notification }, session) {
  let recipients
  if (studentIds) recipients = studentIds
  else if (studentId) recipients = [studentId]
  else if (batchId) recipients = await classStudentIds(organizationId, batchId, session)
  else {
    const classes = await Batch.distinct('_id', { organizationId, status: 'ACTIVE', batchType: { $ne: 'private' } }).session(session)
    recipients = await Enrollment.distinct('studentId', {
      organizationId, batchId: { $in: classes }, billingEndedBefore: null,
    }).session(session)
  }
  if (recipients.length) {
    const pushRecipients = webPushConfig() ? await StudentPushSubscription.distinct('studentId', {
      organizationId, studentId: { $in: recipients },
    }).session(session) : []
    const subscribed = new Set(pushRecipients.map(String))
    const pushNextAt = new Date()
    await StudentNotification.insertMany(recipients.map((recipient) => ({
      ...notification, organizationId, studentId: recipient, ...(batchId && { batchId }),
      ...(subscribed.has(String(recipient)) && { pushNextAt }),
    })), { session, ordered: true })
  }
}
