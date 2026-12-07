import mongoose from 'mongoose'

export const homeworkFileSchema = new mongoose.Schema({
  publicId: { type: String, required: true },
  format: { type: String, enum: ['pdf', 'jpg'], required: true },
  name: { type: String, required: true },
  size: { type: Number, required: true },
})

export function homeworkFileDetails(file) {
  const { _id, format, name, size } = file
  return { _id, format, name, size }
}
