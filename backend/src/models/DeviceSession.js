import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  _id: String,
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: mongoose.Schema.Types.ObjectId,
  version: { type: Number, required: true },
  csrf: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  revoked: Boolean,
}, { versionKey: false })

export default mongoose.model('DeviceSession', schema)
