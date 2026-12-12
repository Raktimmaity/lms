import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { mobile } from './validation.js'

export const phoneHashPrefix = 'h1:'
export const phoneCipherPrefix = 'e1:'
export const phoneUsernamePrefix = 'p1:'
export const phoneUsernamePattern = /^[+\d ()-]+$/
export const phoneKeyPattern = /^[a-f0-9]{64}$/i

function phoneKey(purpose) {
  const key = process.env.PHONE_DATA_KEY
  if (!key || !phoneKeyPattern.test(key)) throw new Error('PHONE_DATA_KEY must be a 32-byte hex key.')
  return createHmac('sha256', Buffer.from(key, 'hex')).update(purpose).digest()
}

function digest(value, purpose) {
  return createHmac('sha256', phoneKey('phone-data:lookup:v1')).update(purpose + '\0' + value).digest('hex')
}

export function phoneKeyCheck() {
  return digest('', 'key-check')
}

export function phoneHash(number) {
  return phoneHashPrefix + digest(number, 'mobile')
}

export function encryptPhone(number) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', phoneKey('phone-data:encryption:v1'), iv)
  const ciphertext = Buffer.concat([cipher.update(number, 'utf8'), cipher.final()])
  return phoneCipherPrefix + Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
}

export function decryptPhone(value) {
  if (!value) return value
  if (!value.startsWith(phoneCipherPrefix)) throw new Error('Invalid encrypted phone data.')
  const payload = Buffer.from(value.slice(phoneCipherPrefix.length), 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', phoneKey('phone-data:encryption:v1'), payload.subarray(0, 12))
  decipher.setAuthTag(payload.subarray(12, 28))
  return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]).toString('utf8')
}

export function protectMobile(number) {
  return { mobile: phoneHash(number), mobileEncrypted: encryptPhone(number) }
}

export function accountUsername(username) {
  return phoneUsernamePattern.test(username) && mobile.safeParse(username).success
    ? phoneUsernamePrefix + digest(username, 'username')
    : username
}

export function protectUsername(username) {
  const stored = accountUsername(username)
  return { username: stored, ...(stored !== username && { phoneUsernameEncrypted: encryptPhone(username) }) }
}

export function publicUserPhones({ mobile: _hash, mobileEncrypted, phoneUsernameEncrypted, username, ...user }) {
  const displayUsername = phoneUsernameEncrypted ? decryptPhone(phoneUsernameEncrypted)
    : username?.startsWith(phoneUsernamePrefix) ? undefined : username
  return {
    ...user,
    ...(displayUsername !== undefined && { username: displayUsername }),
    ...(mobileEncrypted && { mobile: decryptPhone(mobileEncrypted) }),
  }
}

export function publicOrganizationPhone(organization) {
  return { ...organization, mobile: decryptPhone(organization.mobile) }
}
