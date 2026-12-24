import mongoose from 'mongoose'

const interval = new mongoose.Schema({
  date: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
}, { _id: false })

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  date: { type: String, required: true },
  startTime: { type: String, required: true },
  replacement: interval,
  cancelledSlot: interval,
}, { timestamps: true })

schema.index({ organizationId: 1, batchId: 1, date: 1, startTime: 1 }, { unique: true })
schema.index({ organizationId: 1, batchId: 1, 'replacement.date': 1 })

export default mongoose.model('ClassScheduleChange', schema)
