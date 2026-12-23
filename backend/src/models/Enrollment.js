import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  batchName: String,
  monthlyFee: { type: Number, min: 0, required: true, immutable: true },
  firstBillingMonth: { type: String, required: true, immutable: true },
  billingEndedBefore: String,
  exitReason: { type: String, enum: ['promoted', 'left'] },
  billingGaps: [{
    _id: false,
    from: { type: String, required: true },
    before: { type: String, required: true },
  }],
}, { timestamps: true })

schema.index({ organizationId: 1, studentId: 1, batchId: 1 }, { unique: true })
schema.index({ organizationId: 1, batchId: 1 })
schema.index({ organizationId: 1, billingEndedBefore: 1, createdAt: -1, _id: -1 })

export default mongoose.model('Enrollment', schema)
