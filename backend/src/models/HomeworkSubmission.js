import mongoose from 'mongoose'
import { homeworkFileSchema } from './HomeworkFile.js'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  homeworkId: { type: mongoose.Schema.Types.ObjectId, ref: 'Homework', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  file: { type: homeworkFileSchema, required() { return !this.result } },
  result: new mongoose.Schema({
    score: Number,
    total: Number,
    answered: Number,
    pendingGrading: Number,
    review: [{
      _id: false,
      questionId: String,
      answer: mongoose.Schema.Types.Mixed,
      correctAnswer: mongoose.Schema.Types.Mixed,
      correct: Boolean,
      points: Number,
      earned: Number,
    }],
  }, { _id: false }),
  autoSubmitted: Boolean,
  remarks: String,
  gradePercent: { type: Number, min: 0, max: 100 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: Date,
}, { timestamps: true })

schema.index({ organizationId: 1, homeworkId: 1, studentId: 1 }, { unique: true })
schema.index({ organizationId: 1, homeworkId: 1, createdAt: -1 })

export default mongoose.model('HomeworkSubmission', schema)
