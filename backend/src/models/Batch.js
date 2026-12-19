import mongoose from 'mongoose'
import { statuses } from './User.js'

export const batchCategories = ['regular', 'special', 'private']
export const specialAccessModes = ['all_registered', 'selected_classes', 'selected_batches', 'selected_students']
export const accessModes = ['enrolled_only', ...specialAccessModes, 'invite_only']

export const batchTypes = ['REGULAR', 'GRAMMAR_SPECIAL', 'EXTRA']
export const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

const lesson = new mongoose.Schema({
  weekday: { type: String, enum: weekdays, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
}, { _id: false })

const accessPolicy = new mongoose.Schema({
  mode: { type: String, enum: accessModes, required: true },
  allowedClasses: [String],
  allowedBatchIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Batch' }],
  allowedStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
}, { _id: false })

const privateRoom = new mongoose.Schema({
  schoolName: { type: String, required: true },
  className: String,
  section: String,
  invitationSlug: { type: String, required: true, select: false },
  passcodeHash: { type: String, required: true, select: false },
  passcodeEncrypted: { type: String, required: true, select: false },
  maxParticipants: { type: Number, min: 1 },
  enrollmentStatus: { type: String, enum: ['OPEN', 'CLOSED'], default: 'CLOSED' },
  enrollmentExpiresAt: Date,
  roomExpiresAt: Date,
  invitationVersion: { type: Number, default: 1 },
}, { _id: false })

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
  batchCode: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, enum: batchTypes, required: true },
  batchType: {
    type: String, enum: batchCategories,
    default() { return this.type === 'GRAMMAR_SPECIAL' ? 'special' : 'regular' },
  },
  accessPolicy: {
    type: accessPolicy,
    default() {
      if (this.batchType === 'regular') return { mode: 'enrolled_only' }
      if (this.batchType === 'private') return { mode: 'invite_only' }
      return undefined
    },
  },
  privateRoom,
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
}, { timestamps: true, toJSON: { transform: (_batch, value) => {
  if (value.privateRoom) {
    delete value.privateRoom.invitationSlug
    delete value.privateRoom.passcodeHash
    delete value.privateRoom.passcodeEncrypted
  }
  return value
} } })

schema.index({ organizationId: 1, batchCode: 1 }, { unique: true })
schema.index({ 'privateRoom.invitationSlug': 1 }, { unique: true, sparse: true })
schema.index({ organizationId: 1, batchType: 1, status: 1 })

schema.pre('validate', function () {
  const mode = this.accessPolicy?.mode
  if (this.batchType === 'private' && this.privateRoom?.enrollmentStatus !== 'OPEN') this.status = 'INACTIVE'
  if (this.batchType === 'private' && (!this.privateRoom || mode !== 'invite_only')) this.invalidate('privateRoom', 'Private rooms require invitation settings.')
  if (this.batchType !== 'private' && this.privateRoom) this.invalidate('privateRoom', 'Invitation settings require a private room.')
  if (this.batchType === 'regular' && mode !== 'enrolled_only') this.invalidate('accessPolicy', 'Regular batches require enrollment.')
  if (this.batchType === 'special' && mode && !specialAccessModes.includes(mode)) {
    this.invalidate('accessPolicy', 'Select a special batch access policy.')
  }
})

schema.index({ teacherId: 1, status: 1 })

export default mongoose.model('Batch', schema)
