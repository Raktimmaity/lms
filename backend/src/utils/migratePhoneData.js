import mongoose from 'mongoose'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import User from '../models/User.js'
import {
  encryptPhone, phoneHashPrefix, phoneKeyCheck, phoneUsernamePattern, protectMobile, protectUsername,
} from './phoneProtection.js'

const plaintextMobile = { $type: 'string', $nin: [''], $not: /^h1:/ }

async function migrate(collection, filter, projection, protect) {
  const cursor = collection.find(filter, { projection })
  const operations = []
  for await (const record of cursor) {
    const changes = protect(record)
    if (!Object.keys(changes).length) continue
    const original = { _id: record._id }
    for (const field of ['mobile', 'username']) {
      if (field in changes) original[field] = record[field]
    }
    operations.push({ updateOne: { filter: original, update: { $set: changes } } })
    if (operations.length === 250) {
      await collection.bulkWrite(operations)
      operations.length = 0
    }
  }
  if (operations.length) await collection.bulkWrite(operations)
}

function protectUser({ mobile, username }) {
  const changes = mobile && !mobile.startsWith(phoneHashPrefix) ? protectMobile(mobile) : {}
  const protectedUsername = protectUsername(username)
  return protectedUsername.username !== username ? { ...changes, ...protectedUsername } : changes
}

export async function verifyPhoneDataKey() {
  const settings = mongoose.connection.collection('phone_data_settings')
  const keyId = 'phone-data-v1'
  const check = phoneKeyCheck()
  await settings.updateOne({ _id: keyId }, { $setOnInsert: { check } }, { upsert: true }).catch((error) => {
    if (error.code !== 11000) throw error
  })
  const setting = await settings.findOne({ _id: keyId })
  if (setting?.check !== check) throw new Error('PHONE_DATA_KEY does not match this database.')
}

export async function migratePhoneData() {
  await verifyPhoneDataKey()
  await migrate(User.collection, { $or: [{ mobile: plaintextMobile }, { username: phoneUsernamePattern }] },
    { mobile: 1, username: 1 }, protectUser)
  await migrate(Student.collection, { mobile: plaintextMobile }, { mobile: 1 },
    ({ mobile }) => protectMobile(mobile))
  await migrate(Organization.collection, { mobile: { $type: 'string', $nin: [''], $not: /^e1:/ } }, { mobile: 1 },
    ({ mobile }) => ({ mobile: encryptPhone(mobile) }))
}
