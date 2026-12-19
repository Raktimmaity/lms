import assert from 'node:assert/strict'
import test from 'node:test'
import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import Batch from '../src/models/Batch.js'
import { batchCategory, canAccessBatch, registeredBatchActor } from '../src/utils/batchAccess.js'
import { invitationDetails, invitationIsOpen, newRoomPasscode, roomInvitationSlug } from '../src/utils/privateRooms.js'

const regular = { _id: 'five', organizationId: 'lexora', status: 'ACTIVE', type: 'REGULAR', name: 'Five English', className: 'Class 5' }
const other = { ...regular, _id: 'six', className: 'Class 6' }
const sourcePrivate = { ...other, _id: 'room', batchType: 'private' }
const special = { ...regular, _id: 'special', batchType: 'special' }
const actor = (enrollments, studentId = 'student') => registeredBatchActor('lexora', studentId, enrollments, [regular, other, sourcePrivate])
const allowed = (student, mode, targets) => canAccessBatch(student, { ...special, accessPolicy: { mode, ...targets } })
const enrolled = actor([{ batchId: 'five' }])
const unassigned = actor([])
const privateOnly = actor([{ batchId: 'room' }])

test('legacy regular batches require active enrollment and remain organization scoped', () => {
  assert.equal(batchCategory(regular), 'regular')
  assert.equal(batchCategory({ type: 'EXTRA' }), 'regular')
  assert.equal(canAccessBatch(enrolled, regular), true)
  assert.equal(canAccessBatch(enrolled, other), false)
  assert.equal(canAccessBatch(actor([{ batchId: 'five', billingEndedBefore: '2026-12' }]), regular), false)
  assert.equal(canAccessBatch(actor([{ batchId: 'five' }, { batchId: 'six' }]), other), true)
  assert.equal(canAccessBatch(enrolled, { ...regular, organizationId: 'other' }), false)
  assert.equal(canAccessBatch(enrolled, { ...regular, status: 'INACTIVE' }), false)
})

test('all four special policies recalculate from registered student and active regular enrollment', () => {
  assert.equal(allowed(unassigned, 'all_registered'), true)
  assert.equal(allowed(enrolled, 'selected_classes', { allowedClasses: [' class 5 '] }), true)
  assert.equal(allowed(unassigned, 'selected_classes', { allowedClasses: ['class 5'] }), false)
  assert.equal(allowed(privateOnly, 'selected_classes', { allowedClasses: ['class 6'] }), false)
  assert.equal(allowed(enrolled, 'selected_batches', { allowedBatchIds: ['five'] }), true)
  assert.equal(allowed(enrolled, 'selected_batches', { allowedBatchIds: ['six'] }), false)
  assert.equal(allowed(privateOnly, 'selected_batches', { allowedBatchIds: ['room'] }), false)
  assert.equal(allowed(unassigned, 'selected_students', { allowedStudentIds: ['student'] }), true)
  assert.equal(allowed(actor([], 'other-student'), 'selected_students', { allowedStudentIds: ['student'] }), false)
  assert.equal(allowed({ ...enrolled, organizationId: 'other' }, 'all_registered'), false)
})

test('a room name cannot grant access to a different grade', () => {
  const student = registeredBatchActor('lexora', 'student', [{ batchId: 'five' }], [{ ...regular, name: 'Class 6' }])
  assert.equal(allowed(student, 'selected_classes', { allowedClasses: ['class 6'] }), false)
  assert.equal(allowed(student, 'selected_classes', { allowedClasses: ['class 5'] }), true)
  const extra = { ...special, type: 'EXTRA', className: '', accessPolicy: { mode: 'selected_students', allowedStudentIds: ['student'] } }
  assert.equal(canAccessBatch(student, extra), true)
  assert.equal(canAccessBatch(actor([], 'other'), extra), false)
})

test('existing grammar access remains compatible for enrolled and matched students', () => {
  const legacy = { ...regular, _id: 'special', type: 'GRAMMAR_SPECIAL', eligibleClasses: ['Class 5'] }
  assert.equal(batchCategory(legacy), 'special')
  assert.equal(canAccessBatch(enrolled, legacy), true)
  assert.equal(canAccessBatch(actor([{ batchId: 'special' }]), legacy), true)
  assert.equal(canAccessBatch(unassigned, legacy), false)
  assert.equal(canAccessBatch(enrolled, { ...legacy, studentAccess: 'ORGANIZATION' }), true)
})

test('private rooms deny registered access and invitation-only guests cannot access any protected batch', () => {
  assert.equal(canAccessBatch(privateOnly, sourcePrivate), false)
  const guest = { kind: 'guest', organizationId: 'lexora', invitationVersion: 1, verified: false }
  assert.equal(canAccessBatch(guest, sourcePrivate), false)
  assert.equal(canAccessBatch(guest, regular), false)
  assert.equal(allowed(guest, 'all_registered'), false)
})

test('closed enrollment disables a private room and protects its invitation', async () => {
  process.env.PHONE_DATA_KEY ||= randomBytes(32).toString('hex')
  const id = new mongoose.Types.ObjectId()
  const credentials = newRoomPasscode()
  const batch = new Batch({
    organizationId: id, createdBy: id, batchCode: 'BAT-room', name: 'School English', type: 'REGULAR', batchType: 'private',
    accessPolicy: { mode: 'invite_only' },
    privateRoom: { schoolName: 'School', className: 'Class 5', invitationSlug: roomInvitationSlug(), ...credentials },
  })
  await batch.validate()
  const invitation = invitationDetails(batch)
  assert.match(invitation.passcode, /^\d{4}$/)
  assert.match(invitation.slug, /^[A-Za-z0-9_-]{24}$/)
  assert.notEqual(invitation.slug, roomInvitationSlug())
  assert.match(credentials.passcodeHash, /^[a-f0-9]{32}:[a-f0-9]{64}$/)
  const json = batch.toJSON()
  assert.equal(json.privateRoom.passcodeHash, undefined)
  assert.equal(json.privateRoom.passcodeEncrypted, undefined)
  assert.equal(json.privateRoom.invitationSlug, undefined)
  assert.equal(invitationIsOpen(batch), false)
  assert.equal(batch.status, 'INACTIVE')
  assert.equal(invitation.status, 'INACTIVE')
  batch.privateRoom.enrollmentStatus = 'OPEN'
  batch.status = 'ACTIVE'
  assert.equal(invitationIsOpen(batch), true)
  batch.privateRoom.enrollmentStatus = 'CLOSED'
  await batch.validate()
  assert.equal(batch.status, 'INACTIVE')
  batch.privateRoom.enrollmentStatus = 'OPEN'
  batch.status = 'INACTIVE'
  assert.equal(invitationIsOpen(batch), false)
  batch.status = 'ACTIVE'
  batch.privateRoom.enrollmentExpiresAt = new Date(Date.now() - 1000)
  assert.equal(invitationIsOpen(batch), false)
})
