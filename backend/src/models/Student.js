import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  name: { type: String, required: true },
  nameKey: { type: String, required: true, select: false },
  mobile: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
  status: { type: String, enum: ['ACTIVE', 'BLOCKED', 'DELETED'], default: 'ACTIVE' },
}, { timestamps: true })

schema.index({ organizationId: 1, nameKey: 1, mobile: 1 }, { unique: true })

export default mongoose.model('Student', schema)
