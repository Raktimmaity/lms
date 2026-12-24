import mongoose from 'mongoose'

// Opening a test must not create a graded submission or affect homework counts.
const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  homeworkId: { type: mongoose.Schema.Types.ObjectId, required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  attemptKey: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
})

schema.index({ organizationId: 1, homeworkId: 1, studentId: 1 }, { unique: true })

export default mongoose.model('ClassTestEntry', schema)
