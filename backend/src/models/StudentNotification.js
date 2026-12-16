import mongoose from 'mongoose'

export const notificationViews = ['home', 'classes', 'homework', 'learn', 'ask-doubt', 'study-feedback', 'scores', 'syllabus', 'submissions']

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch' },
  title: { type: String, required: true },
  detail: String,
  view: { type: String, enum: notificationViews, required: true },
  readAt: { type: Date, default: null },
  pushNextAt: Date,
  pushAttempts: { type: Number, default: 0 },
}, { timestamps: true })

schema.index({ organizationId: 1, studentId: 1, createdAt: -1, _id: -1 })
schema.index({ organizationId: 1, studentId: 1, readAt: 1 })
schema.index({ pushNextAt: 1, _id: 1 }, { partialFilterExpression: { pushNextAt: { $exists: true } } })

export default mongoose.model('StudentNotification', schema)
