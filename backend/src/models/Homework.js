import mongoose from 'mongoose'
import { homeworkFileDetails, homeworkFileSchema } from './HomeworkFile.js'
import { questionSchema } from './LessonPlan.js'

export const homeworkDetails = 'type batchId lessonPlanId lessonTitle chapter topic title instructions dueDate createdAt attachments'

export function publicHomework(item) {
  const { questions, attachments, ...details } = item.toJSON?.() ?? item
  return { ...details, attachments: (attachments ?? []).map(homeworkFileDetails) }
}

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  lessonPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'LessonPlan', required: true },
  lessonTitle: { type: String, required: true },
  chapter: { type: String, required: true },
  topic: { type: String, required: true },
  title: { type: String, required: true },
  instructions: String,
  dueDate: String,
  attachments: [homeworkFileSchema],
  type: { type: String, enum: ['file', 'practice'], default: 'file' },
  questions: { type: [questionSchema], default: undefined },
  deletedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, createdAt: -1 })
schema.index({ organizationId: 1, batchId: 1, createdAt: -1 })

export default mongoose.model('Homework', schema)
