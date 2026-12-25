import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import DeviceSession from '../models/DeviceSession.js'
import { nativePushConfigured } from './nativePush.js'
import StudentNotification from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import { classStudentIds } from './studentWorkspace.js'
import { webPushConfig } from './webPushConfig.js'

export async function recordStudentNotification({ organizationId, batchId, studentId, studentIds, reminderKey, ...notification }, session) {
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
  return recordNotifications({ organizationId, ...(batchId && { batchId }), reminderKey, ...notification }, 'studentId', recipients, session)
}

export function recordTeacherNotification({ teacherId, reminderKey, ...notification }, session) {
  return recordNotifications({
    ...notification,
    ...(reminderKey && { reminderKey: `${reminderKey}/${teacherId}` }),
  }, 'teacherId', [teacherId], session)
}

async function recordNotifications({ organizationId, reminderKey, ...notification }, recipientField, recipients, session) {
  if (reminderKey && recipients.length) {
    const notified = new Set((await StudentNotification.distinct(recipientField, {
      organizationId, reminderKey,
    }).session(session ?? null)).map(String))
    recipients = recipients.filter((recipient) => !notified.has(String(recipient)))
  }
  if (recipients.length && (!notification.reminderEndsAt || notification.reminderEndsAt > new Date())) {
    const pushRecipients = webPushConfig() ? await StudentPushSubscription.distinct(recipientField, {
      organizationId, [recipientField]: { $in: recipients },
    }).session(session) : []
    const subscribed = new Set(pushRecipients.map(String))
    const pushNextAt = new Date()
    const nativeRecipient = `nativePush.${recipientField}`
    const nativeRecipients = nativePushConfigured() ? await DeviceSession.distinct(nativeRecipient, {
      organizationId, [nativeRecipient]: { $in: recipients }, revoked: { $ne: true }, expiresAt: { $gt: pushNextAt },
    }).session(session) : []
    const nativeSubscribed = new Set(nativeRecipients.map(String))
    const documents = recipients.map((recipient) => ({
      ...notification, organizationId, [recipientField]: recipient,
      ...(subscribed.has(String(recipient)) && { pushNextAt }),
      ...(nativeSubscribed.has(String(recipient)) && { nativePushNextAt: pushNextAt }),
    }))
    if (!reminderKey) {
      await StudentNotification.insertMany(documents, { session, ordered: true })
      return
    }
    await StudentNotification.bulkWrite(documents.map((document) => ({
      updateOne: {
        filter: { organizationId, [recipientField]: document[recipientField], reminderKey },
        update: { $setOnInsert: { ...document, reminderKey, createdAt: pushNextAt, updatedAt: pushNextAt } },
        upsert: true, timestamps: false,
      },
    })), { session, ordered: false })
  }
}
