import mongoose from 'mongoose'

// One record per graded lesson practice attempt, so teachers can review every try.
const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  lessonPlanId: { type: mongoose.Schema.Types.ObjectId, required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  attempt: { type: Number, required: true },
  score: { type: Number, required: true },
  total: { type: Number, required: true },
}, { timestamps: { createdAt: true, updatedAt: false } })

schema.index({ organizationId: 1, lessonPlanId: 1, studentId: 1, attempt: 1 }, { unique: true })

export default mongoose.model('LessonPracticeAttempt', schema)

const Model = mongoose.models.LessonPracticeAttempt

export async function recordLessonAttempt(key, { score, total }) {
  // Retry on a duplicate number when two submissions from the same student race.
  for (let tries = 0; tries < 3; tries++) {
    const last = await Model.findOne(key).sort({ attempt: -1 }).select('attempt').lean()
    try {
      return await Model.create({ ...key, attempt: (last?.attempt ?? 0) + 1, score, total })
    } catch (error) {
      if (error.code !== 11000) throw error
    }
  }
}
