import mongoose from 'mongoose'

// organizationId is null for announcements the super admin sends to every user.
// Teacher announcements belong to one organization and reach its students.
const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },
  authorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  authorName: { type: String, required: true },
  authorRole: { type: String, enum: ['SUPER_ADMIN', 'TEACHER'], required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  deletedAt: { type: Date, default: null },
}, { timestamps: true })

schema.index({ organizationId: 1, deletedAt: 1, createdAt: -1 })

export default mongoose.model('Announcement', schema)
