import mongoose from 'mongoose'

const fileFields = {
  publicId: { type: String, required: true },
  format: { type: String, enum: ['pdf', 'jpg'], required: true },
  name: { type: String, required: true },
  size: { type: Number, required: true },
}

export const homeworkFileSchema = new mongoose.Schema(fileFields)
export const lessonMaterialSchema = new mongoose.Schema({
  ...fileFields,
  format: { type: String, enum: ['pdf', 'doc', 'docx', 'jpg', 'png', 'webp'], required: true },
})

export function homeworkFileDetails(file) {
  if (!file) return null
  const { _id, format, name, size } = file
  return { _id, format, name, size }
}
