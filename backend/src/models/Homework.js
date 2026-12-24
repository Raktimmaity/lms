import mongoose from 'mongoose'
import { homeworkFileDetails, homeworkFileSchema } from './HomeworkFile.js'
import { questionSchema } from './LessonPlan.js'

export const homeworkDetails = 'type batchId testClassName lessonPlanId lessonTitle chapter topic title instructions dueDate createdAt attachments startsAt durationMinutes'

export function homeworkForBatches(ids) {
  return { $or: [{ batchId: { $in: ids } }, { testBatchIds: { $in: ids } }] }
}

export function publicHomework(item) {
  const { questions, attachments, testBatchIds, ...details } = item.toJSON?.() ?? item
  return { ...details, attachments: (attachments ?? []).map(homeworkFileDetails) }
}

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  testClassName: String,
  testBatchIds: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
  lessonPlanId: { type: mongoose.Schema.Types.ObjectId, ref: 'LessonPlan', required() { return this.type !== 'class-test' } },
  lessonTitle: { type: String, required() { return this.type !== 'class-test' } },
  chapter: { type: String, required() { return this.type !== 'class-test' } },
  topic: { type: String, required() { return this.type !== 'class-test' } },
  title: { type: String, required: true },
  instructions: String,
  dueDate: String,
  attachments: [homeworkFileSchema],
  type: { type: String, enum: ['file', 'practice', 'class-test'], default: 'file' },
  startsAt: Date,
  durationMinutes: Number,
  questions: { type: [questionSchema], default: undefined },
  deletedAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, createdAt: -1 })
schema.index({ organizationId: 1, batchId: 1, createdAt: -1 })

schema.index({ organizationId: 1, testBatchIds: 1 })
schema.index({ deletedAt: 1, type: 1, startsAt: 1 })
schema.index({ deletedAt: 1, dueDate: 1 })

export default mongoose.model('Homework', schema)
