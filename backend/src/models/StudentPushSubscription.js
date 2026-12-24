import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student' },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  endpoint: { type: String, required: true, unique: true },
  keys: {
    p256dh: { type: String, required: true },
    auth: { type: String, required: true },
  },
  enabledAt: { type: Date, required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, studentId: 1, enabledAt: 1 })
schema.index({ organizationId: 1, teacherId: 1, enabledAt: 1 })

export default mongoose.model('StudentPushSubscription', schema)
