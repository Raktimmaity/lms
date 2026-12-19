import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import Batch from '../models/Batch.js'
import ApiError from './ApiError.js'

function key(purpose) {
  return createHmac('sha256', Buffer.from(process.env.PHONE_DATA_KEY, 'hex')).update(`private-room:v1:${purpose}`).digest()
}

export function roomInvitationSlug() {
  return randomBytes(18).toString('base64url')
}

export function newRoomPasscode(previous) {
  const skip = previous === undefined ? 10_000 : Number(previous)
  const candidate = randomInt(previous === undefined ? 10_000 : 9_999)
  const passcode = String(candidate < skip ? candidate : candidate + 1).padStart(4, '0')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key('encryption'), iv)
  const ciphertext = Buffer.concat([cipher.update(passcode, 'utf8'), cipher.final()])
  const salt = randomBytes(16).toString('hex')
  const digest = createHmac('sha256', key('hash')).update(`${salt}:${passcode}`).digest('hex')
  return {
    passcodeHash: `${salt}:${digest}`,
    passcodeEncrypted: Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url'),
  }
}

export function verifyRoomPasscode(passcode, storedHash) {
  if (!/^[0-9a-f]{32}:[0-9a-f]{64}$/.test(storedHash ?? '')) return false
  const [salt, digest] = storedHash.split(':')
  const actual = createHmac('sha256', key('hash')).update(`${salt}:${passcode}`).digest()
  return timingSafeEqual(actual, Buffer.from(digest, 'hex'))
}

function decryptPasscode(value) {
  const payload = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key('encryption'), payload.subarray(0, 12))
  decipher.setAuthTag(payload.subarray(12, 28))
  return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]).toString('utf8')
}

export const invitationSecrets = '+privateRoom.invitationSlug +privateRoom.passcodeHash +privateRoom.passcodeEncrypted'

export async function findPrivateRoom(filter, session = null) {
  const batch = await Batch.findOne({ ...filter, batchType: 'private' }).select(invitationSecrets).session(session)
  if (!batch) throw new ApiError(404, 'Private room not found.')
  return batch
}

export function invitationDetails(batch) {
  const room = batch.privateRoom
  return {
    name: batch.name, status: room.enrollmentStatus === 'OPEN' ? batch.status : 'INACTIVE', slug: room.invitationSlug,
    passcode: decryptPasscode(room.passcodeEncrypted),
    enrollmentStatus: room.enrollmentStatus, invitationVersion: room.invitationVersion,
  }
}

export function invitationIsOpen(batch, now = Date.now()) {
  const room = batch?.privateRoom
  return batch?.status === 'ACTIVE' && room?.enrollmentStatus === 'OPEN'
    && (!room.enrollmentExpiresAt || room.enrollmentExpiresAt.getTime() > now)
    && (!room.roomExpiresAt || room.roomExpiresAt.getTime() > now)
}
