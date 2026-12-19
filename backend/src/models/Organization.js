import mongoose from 'mongoose'
import { statuses } from './User.js'
import { publicOrganizationPhone } from '../utils/phoneProtection.js'

export const organizationTypes = ['PRIVATE_TUITION', 'SCHOOL', 'COACHING', 'ONLINE']
export const tuitionTypes = ['PRIVATE_TUITION', 'COACHING', 'ONLINE']

const schema = new mongoose.Schema({
  name: { type: String, required: true },
  primarySubject: { type: String, default: 'English' },
  hiddenBuiltInClassTypes: [String],
  builtInLabels: { REGULAR: String, GRAMMAR_SPECIAL: String, EXTRA: String, PRIVATE: String },
  organizationCode: { type: String, required: true, unique: true },
  type: { type: String, required: true, enum: organizationTypes },
  logo: String,
  uploadedLogo: { type: String, select: false },
  description: String,
  contactPerson: String,
  email: String,
  mobile: String,
  address: String,
  status: { type: String, enum: statuses, default: 'ACTIVE' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  teacherAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
  scheduleRevision: { type: Number, default: 0, select: false },
}, { timestamps: true, toJSON: { transform: (_document, value) => publicOrganizationPhone(value) } })

export default mongoose.model('Organization', schema)
