import mongoose from 'mongoose'

export const customClassKinds = ['REGULAR', 'GRAMMAR_SPECIAL', 'PRIVATE']

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  name: { type: String, required: true },
  nameKey: { type: String, required: true, select: false },
  kind: { type: String, enum: customClassKinds, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, nameKey: 1 }, { unique: true })

export default mongoose.model('ClassType', schema)
