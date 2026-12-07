import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  enrollmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment', required: true, immutable: true },
  billingMonth: { type: String, required: true, immutable: true },
  collectionMonth: { type: String, required: true, immutable: true },
  amountPaise: { type: Number, min: 1, required: true, immutable: true },
  paidAt: { type: Date, required: true, immutable: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
})

schema.index({ organizationId: 1, enrollmentId: 1, billingMonth: 1 }, { unique: true })
schema.index({ organizationId: 1, collectionMonth: 1 })

export default mongoose.model('FeePayment', schema)
