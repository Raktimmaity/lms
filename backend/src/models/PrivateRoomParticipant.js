import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, required: true },
  browserId: { type: String, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } })

schema.index({ organizationId: 1, batchId: 1, browserId: 1 }, { unique: true })

export default mongoose.model('PrivateRoomParticipant', schema)
