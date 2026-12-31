import mongoose from 'mongoose'

// Opening a test must not create a graded submission or affect homework counts.
const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  homeworkId: { type: mongoose.Schema.Types.ObjectId, required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  attemptKey: { type: String, required: true },
  // The student's own timer starts here. Older entries fall back to the _id timestamp.
  startedAt: Date,
  // Only legacy claims have an expiry. New claims retain attendance after the test ends.
  expiresAt: { type: Date, expires: 0 },
})

schema.index({ organizationId: 1, homeworkId: 1, studentId: 1 }, { unique: true })

export default mongoose.model('ClassTestEntry', schema)
