import mongoose from 'mongoose'

export const studyCategories = ['LITERATURE', 'GRAMMAR', 'WRITING', 'VOCABULARY', 'COMPREHENSION', 'PRACTICE', 'WORD_OF_DAY']

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', default: null },
  category: { type: String, enum: studyCategories, required: true },
  title: { type: String, required: true },
  content: { type: String, required: true },
  publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  archivedAt: Date,
}, { timestamps: true })

schema.index({ organizationId: 1, batchId: 1, createdAt: -1 })

export default mongoose.model('StudyResource', schema)
