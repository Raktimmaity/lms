import mongoose from 'mongoose'
import { homeworkFileDetails, lessonMaterialSchema } from './HomeworkFile.js'

const videoSchema = new mongoose.Schema({ title: String, videoId: String })
export const questionSchema = new mongoose.Schema({
  type: String,
  prompt: String,
  sectionTitle: String,
  sectionInstructions: String,
  options: { type: [String], default: undefined },
  correctOption: Number,
  correctOptions: { type: [Number], default: undefined },
  points: Number,
  answer: String,
})

export const lessonContentDetails = 'materials videos questions'

export function publicLessonPlan(plan) {
  const { materials, ...details } = plan.toObject ? plan.toObject() : plan
  return { ...details, materials: (materials ?? []).map(homeworkFileDetails) }
}

export function studentLessonSummary(plan) {
  const { questions, ...summary } = publicLessonPlan(plan)
  return { ...summary, practiceQuestionCount: questions?.length ?? 0 }
}

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  date: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  title: { type: String, required: true },
  chapter: { type: String, required: true },
  topic: { type: String, required: true },
  discussion: { type: String, required: true },
  completedAt: Date,
  materials: [lessonMaterialSchema],
  videos: [videoSchema],
  questions: [questionSchema],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, batchId: 1, date: 1, startTime: 1 }, { unique: true })

export default mongoose.model('LessonPlan', schema)
