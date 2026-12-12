import mongoose from 'mongoose'
import { publicUserPhones } from '../utils/phoneProtection.js'

export const roles = ['SUPER_ADMIN', 'TEACHER', 'STUDENT']
export const statuses = ['ACTIVE', 'INACTIVE']

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  primarySubject: String,
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  email: { type: String, trim: true, lowercase: true },
  mobile: { type: String, index: true },
  mobileEncrypted: String,
  phoneUsernameEncrypted: String,
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, required: true, enum: roles, index: true },
  status: { type: String, enum: statuses, default: 'ACTIVE' },
  mustChangePassword: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0, select: false },
  lastLogin: Date,
  scheduleRevision: { type: Number, default: 0, select: false },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, value) {
      delete value.passwordHash
      delete value.tokenVersion
      delete value.scheduleRevision
      return publicUserPhones(value)
    },
  },
})

export default mongoose.model('User', schema)
