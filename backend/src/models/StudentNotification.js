import mongoose from 'mongoose'

export const notificationViews = ['home', 'classes', 'homework', 'learn', 'ask-doubt', 'study-feedback', 'scores', 'syllabus', 'submissions', 'fees', 'support']

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required() { return !this.teacherId } },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  title: { type: String, required: true },
  detail: String,
  scheduleChange: Boolean,
  classSlot: String,
  view: { type: String, required: true, validate(value) {
    return (this.teacherId ? ['student-doubts', 'pending-fees', 'support'] : notificationViews).includes(value)
  } },
  readAt: { type: Date, default: null },
  pushNextAt: Date,
  nativePushNextAt: Date,
  nativePushAttempts: Number,
  pushAttempts: { type: Number, default: 0 },
  reminderKey: String,
  reminderEndsAt: Date,
}, { timestamps: true })

schema.index({ organizationId: 1, studentId: 1, createdAt: -1, _id: -1 })
schema.index({ organizationId: 1, studentId: 1, readAt: 1 })
schema.index({ organizationId: 1, teacherId: 1, createdAt: -1, _id: -1 })
schema.index({ organizationId: 1, teacherId: 1, readAt: 1 })
schema.index({ pushNextAt: 1, _id: 1 }, { partialFilterExpression: { pushNextAt: { $exists: true } } })
schema.index({ nativePushNextAt: 1, _id: 1 }, { partialFilterExpression: { nativePushNextAt: { $exists: true } } })
schema.index({ organizationId: 1, reminderKey: 1, studentId: 1 }, {
  unique: true, partialFilterExpression: { reminderKey: { $exists: true } },
})

export default mongoose.model('StudentNotification', schema)
