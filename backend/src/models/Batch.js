import mongoose from 'mongoose'
import { statuses } from './User.js'

export const batchTypes = ['REGULAR', 'GRAMMAR_SPECIAL', 'EXTRA']
export const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

const lesson = new mongoose.Schema({
  weekday: { type: String, enum: weekdays, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
}, { _id: false })

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchCode: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, enum: batchTypes, required: true },
  classTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassType', default: null },
  classTypeName: String,
  className: String,
  board: String,
  eligibleClasses: [String],
  studentAccess: { type: String, enum: ['SELECTED_CLASSES', 'ORGANIZATION'], default: 'SELECTED_CLASSES' },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  schedule: [lesson],
  timezone: { type: String, default: 'Asia/Kolkata' },
  monthlyFee: { type: Number, min: 0, default: 0 },
  maxStudents: { type: Number, min: 1 },
  status: { type: String, enum: statuses, default: 'ACTIVE' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })

schema.index({ organizationId: 1, batchCode: 1 }, { unique: true })
schema.index({ teacherId: 1, status: 1 })

export default mongoose.model('Batch', schema)
