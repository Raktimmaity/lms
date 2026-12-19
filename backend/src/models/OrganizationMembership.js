import mongoose from 'mongoose'
import { statuses } from './User.js'

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  status: { type: String, enum: statuses, default: 'ACTIVE' },
  joinedAt: { type: Date, default: Date.now },
  grades: { type: [String], default: [], select: false },
}, { timestamps: true })

schema.index({ userId: 1, organizationId: 1 }, { unique: true })
schema.index({ organizationId: 1, status: 1 })

export default mongoose.model('OrganizationMembership', schema)
