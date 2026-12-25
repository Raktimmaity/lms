import { cert, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import DeviceSession from '../models/DeviceSession.js'
import User from '../models/User.js'

let messaging

export function nativePushConfigured() {
  return Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
}

export function nativePushScope({ organizationId, studentId, teacherId }, createdAt) {
  return {
    organizationId,
    ...(teacherId ? { 'nativePush.teacherId': teacherId } : { 'nativePush.studentId': studentId }),
    'nativePush.enabledAt': { $lte: createdAt },
    expiresAt: { $gt: new Date() },
    revoked: { $ne: true },
  }
}

export async function sendNativePush(device, scope, userId, payload, expiresAt) {
  const filter = { ...scope, _id: device._id, userId, 'nativePush.token': device.nativePush.token }
  const [live, user] = await Promise.all([
    DeviceSession.exists(filter),
    User.exists({ _id: userId, status: 'ACTIVE', tokenVersion: device.version, mustChangePassword: { $ne: true } }),
  ])
  const ttl = expiresAt - Date.now()
  if (!live || !user || ttl <= 0) return false
  try {
    messaging ??= getMessaging(initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)),
    }, 'lexora-native-push'))
    await messaging.send({
      token: device.nativePush.token,
      notification: { title: payload.organizationName, body: 'You have a new notification.' },
      data: { id: payload.id, audience: payload.audience ?? 'student' },
      android: { ttl, priority: 'high', notification: { tag: payload.id } },
      apns: {
        headers: {
          'apns-push-type': 'alert', 'apns-priority': '10',
          'apns-expiration': String(Math.floor(expiresAt / 1000)), 'apns-collapse-id': payload.id,
        },
      },
    })
    return false
  } catch (error) {
    if (error.code === 'messaging/registration-token-not-registered' || error.code === 'messaging/invalid-registration-token') {
      await DeviceSession.updateOne(filter, { $unset: { nativePush: 1 } })
      return false
    }
    console.warn('Native push send failed.', error.code ?? error.name)
    return ['messaging/server-unavailable', 'messaging/internal-error', 'messaging/unknown-error',
      'messaging/quota-exceeded', 'messaging/message-rate-exceeded', 'messaging/device-message-rate-exceeded',
      'app/network-error', 'app/network-timeout'].includes(error.code)
  }
}
