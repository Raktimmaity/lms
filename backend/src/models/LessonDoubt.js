import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  lessonPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'LessonPlan', required: true },
  studentName: { type: String, required: true },
  className: { type: String, required: true },
  lessonTitle: { type: String, required: true },
  topic: { type: String, required: true },
  lessonDate: { type: String, required: true },
  question: { type: String, required: true, trim: true, maxlength: 2000 },
  reply: { type: String, trim: true, maxlength: 2000 },
  repliedAt: Date,
}, { timestamps: true })

schema.index({ organizationId: 1, studentId: 1, createdAt: -1, _id: -1 })
schema.index({ organizationId: 1, teacherId: 1, createdAt: -1, _id: -1 })

export default mongoose.model('LessonDoubt', schema)
