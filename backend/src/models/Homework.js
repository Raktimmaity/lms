import mongoose from 'mongoose'
import { homeworkFileDetails, homeworkFileSchema } from './HomeworkFile.js'

export const homeworkDetails = 'batchId lessonPlanId lessonTitle chapter topic title instructions dueDate createdAt attachments'

export function publicHomework(item) {
  const value = item.toJSON?.() ?? item
  return { ...value, attachments: (value.attachments ?? []).map(homeworkFileDetails) }
}

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  lessonPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'LessonPlan', required: true },
  lessonTitle: { type: String, required: true },
  chapter: { type: String, required: true },
  topic: { type: String, required: true },
  title: { type: String, required: true },
  instructions: { type: String, required: true },
  dueDate: String,
  attachments: [homeworkFileSchema],
  deletedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, createdAt: -1 })
schema.index({ organizationId: 1, batchId: 1, createdAt: -1 })

export default mongoose.model('Homework', schema)
