import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  _id: String,
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  organizationId: mongoose.Schema.Types.ObjectId,
  version: { type: Number, required: true },
  csrf: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  revoked: Boolean,
  nativePush: {
    type: new mongoose.Schema({
      token: String, platform: String, enabledAt: Date,
      studentId: mongoose.Schema.Types.ObjectId,
      teacherId: mongoose.Schema.Types.ObjectId,
    }, { _id: false }),
    select: false,
  },
}, { versionKey: false })

schema.index({ 'nativePush.token': 1 }, { unique: true, sparse: true })
schema.index({ organizationId: 1, 'nativePush.studentId': 1 })
schema.index({ organizationId: 1, 'nativePush.teacherId': 1 })
export default mongoose.model('DeviceSession', schema)
