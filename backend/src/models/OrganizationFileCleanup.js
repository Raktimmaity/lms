import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  publicId: { type: String, required: true },
  lesson: { type: Boolean, required: true },
  retryAt: { type: Date, default: Date.now, index: true },
})

export default mongoose.model('OrganizationFileCleanup', schema)
