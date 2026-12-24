import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, required: true },
  source: { type: String, enum: ['lesson', 'weekly'], required: true },
  setKey: { type: String, required: true },
  scores: [new mongoose.Schema({
    chapter: String, topic: String, title: String, score: Number, total: Number,
  }, { _id: false })],
}, { timestamps: true })

schema.index({ organizationId: 1, studentId: 1, source: 1, setKey: 1 }, { unique: true })

export default mongoose.model('PracticeProgress', schema)
