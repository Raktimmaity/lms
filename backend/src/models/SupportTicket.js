import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reporterName: { type: String, required: true },
  reporterRole: { type: String, enum: ['STUDENT', 'TEACHER'], required: true },
  kind: { type: String, enum: ['bug', 'feedback', 'suggestion'], required: true },
  subject: String,
  rating: { type: Number, min: 1, max: 5 },
  message: { type: String, required: true },
  status: { type: String, enum: ['new', 'read', 'solved'], default: 'new', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, reporterId: 1, createdAt: -1, _id: -1 })
schema.index({ organizationId: 1, kind: 1, status: 1, createdAt: -1 })
schema.index({ kind: 1, status: 1, createdAt: -1 })

export default mongoose.model('SupportTicket', schema)
