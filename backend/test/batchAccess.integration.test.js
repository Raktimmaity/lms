import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import mongoose from 'mongoose'
import createApp from '../src/app.js'
import { sessionTools } from '../src/middleware/auth.js'
import Batch from '../src/models/Batch.js'
import Enrollment from '../src/models/Enrollment.js'
import Homework from '../src/models/Homework.js'
import HomeworkSubmission from '../src/models/HomeworkSubmission.js'
import LessonPlan from '../src/models/LessonPlan.js'
import Organization from '../src/models/Organization.js'
import Membership from '../src/models/OrganizationMembership.js'
import Student from '../src/models/Student.js'
import User from '../src/models/User.js'
import { initializeModels } from '../src/models/index.js'

const uri = process.env.LEXORA_TEST_MONGODB_URI
const env = { NODE_ENV: 'test', JWT_SECRET: randomBytes(32).toString('hex'), CLIENT_URL: 'http://localhost:5173' }

test('batch routes enforce scope and verified guests can read only their room lessons', { skip: !uri }, async (t) => {
  process.env.PHONE_DATA_KEY = randomBytes(32).toString('hex')
  await mongoose.connect(uri, { dbName: `lexora_batch_test_${randomBytes(8).toString('hex')}`, serverSelectionTimeoutMS: 5000 })
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase()
    } finally {
      await mongoose.disconnect()
    }
  })
  await initializeModels()
  const server = createApp(env).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())))
  const base = `http://127.0.0.1:${server.address().port}/api`
  const sessions = sessionTools(env)

  async function account(role, username) {
    return User.create({ name: username, username, passwordHash: 'unused-fixture', role, mustChangePassword: false })
  }

  async function credentials(user, organization) {
    const session = await sessions.create(user, organization)
    return { Cookie: `lms_session=${session.token}`, 'X-CSRF-Token': session.csrf }
  }

  async function request(path, expected, headers, method = 'GET', data) {
    const response = await fetch(base + path, {
      method, headers: { ...headers, ...(data && { 'Content-Type': 'application/json' }) },
      ...(data && { body: JSON.stringify(data) }),
    })
    const body = await response.json()
    assert.equal(response.status, expected, `${method} ${path}: ${body.message}`)
    return { body: body.data, headers: response.headers }
  }

  const teacher = await account('TEACHER', 'teacher')
  const organization = await Organization.create({ name: 'Tuition', organizationCode: 'ORG-01', type: 'PRIVATE_TUITION', createdBy: teacher._id })
  const foreignOrg = await Organization.create({ name: 'Other', organizationCode: 'ORG-02', type: 'PRIVATE_TUITION', createdBy: teacher._id })
  await Membership.create({ userId: teacher._id, organizationId: organization._id })
  const teacherHeaders = await credentials(teacher, organization)
  const workspace = '/organization/workspaces/' + organization._id
  const prefix = workspace + '/batches'
  const grades = ['Class 5', 'Class 6', 'Foundation']
  assert.deepEqual((await request(workspace + '/grades', 200, teacherHeaders)).body, [])
  await request(workspace + '/grades', 400, teacherHeaders, 'PUT', { grades: ['Class 5', 'class 5'] })
  await request(workspace + '/grades', 200, teacherHeaders, 'PUT', { grades })
  assert.deepEqual((await request(workspace + '/grades', 200, teacherHeaders)).body, grades)
  const privateType = (await request(workspace + '/class-types', 201, teacherHeaders, 'POST', {
    name: 'School group', kind: 'PRIVATE',
  })).body
  const studentUser = await account('STUDENT', 'student')
  const otherUser = await account('STUDENT', 'another')
  const student = await Student.create({ organizationId: organization._id, userId: studentUser._id, name: 'Student', nameKey: 'student', mobile: 'fixture-1', mobileEncrypted: 'unused' })
  const otherStudent = await Student.create({ organizationId: organization._id, userId: otherUser._id, name: 'Another', nameKey: 'another', mobile: 'fixture-2', mobileEncrypted: 'unused' })
  const studentHeaders = await credentials(studentUser, organization)
  const otherHeaders = await credentials(otherUser, organization)
  const schedule = [{ weekday: 'MONDAY', startTime: '15:00', endTime: '16:00' }]
  const batchFixture = { createdBy: teacher._id, type: 'REGULAR', status: 'ACTIVE', schedule }
  const regular = await Batch.create({ ...batchFixture, organizationId: organization._id, batchCode: 'A', name: 'Class 5 English', className: 'Class 5' })
  const other = await Batch.create({ ...batchFixture, organizationId: organization._id, batchCode: 'B', name: 'Class 6 English', className: 'Class 6' })
  const foreign = await Batch.create({ ...batchFixture, organizationId: foreignOrg._id, batchCode: 'C', name: 'Other Class 5' })
  const enrollment = await Enrollment.create({
    organizationId: organization._id, studentId: student._id, batchId: regular._id, monthlyFee: 0, firstBillingMonth: '2026-01',
  })
  await Enrollment.create({ organizationId: organization._id, studentId: otherStudent._id, batchId: regular._id, monthlyFee: 0, firstBillingMonth: '2026-01' })

  await request(prefix, 400, teacherHeaders, 'POST', {
    name: 'Unselected grade', type: 'REGULAR', batchType: 'regular', className: 'Class 8', schedule,
  })
  const special = (await request(prefix, 201, teacherHeaders, 'POST', {
    name: 'Grammar program', type: 'GRAMMAR_SPECIAL', batchType: 'special', schedule,
    accessPolicy: { mode: 'selected_batches', allowedBatchIds: [String(regular._id)] },
  })).body
  const portal = (await request('/student/portal', 200, studentHeaders)).body
  assert.deepEqual(new Set(portal.classes.map(({ batchType }) => batchType)), new Set(['regular', 'special']))
  await request(`${prefix}/${special._id}`, 400, teacherHeaders, 'PATCH', {
    accessPolicy: { mode: 'selected_batches', allowedBatchIds: [String(foreign._id)] },
  })
  await request(`${prefix}/${regular._id}`, 409, teacherHeaders, 'PATCH', { batchType: 'private' })

  const privateRoom = (await request(prefix, 201, teacherHeaders, 'POST', {
    name: 'School room', type: 'REGULAR', batchType: 'private', classTypeId: privateType._id, schedule: [],
    privateRoom: { schoolName: 'Example School' },
  })).body
  assert.deepEqual(Object.keys(privateRoom.privateRoom).filter((key) => /slug|passcode/i.test(key)), [])
  assert.equal(privateRoom.classTypeName, 'School group')
  assert.ok(!privateRoom.className)
  assert.equal(privateRoom.status, 'INACTIVE')
  const invitationPath = `${prefix}/${privateRoom._id}/invitation`
  const invitation = await request(invitationPath, 200, teacherHeaders)
  assert.equal(invitation.headers.get('x-lms-cache-ttl'), null)
  assert.match(invitation.body.passcode, /^\d{4}$/)
  await request(invitationPath, 403, studentHeaders)
  await request(`/organization/workspaces/${foreignOrg._id}/batches/${privateRoom._id}/invitation`, 403, teacherHeaders)
  await request(`/room-invitations/${invitation.body.slug}`, 404)
  await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'open' })
  assert.deepEqual((await request(`/room-invitations/${invitation.body.slug}`, 200)).body, { status: 'passcode_required', roomName: 'School room', schoolName: 'Example School' })
  const closed = (await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'close' })).body
  assert.equal(closed.status, 'INACTIVE')
  await request(invitationPath, 409, teacherHeaders, 'PATCH', { action: 'activate' })
  await request(`${prefix}/${privateRoom._id}/status`, 409, teacherHeaders, 'PATCH', { status: 'ACTIVE' })
  const reopened = (await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'open' })).body
  assert.equal(reopened.status, 'ACTIVE')
  const rotated = (await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'regenerate' })).body
  await request(`/room-invitations/${invitation.body.slug}`, 404)
  await request(`/room-invitations/${rotated.slug}`, 200)
  const reset = (await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'reset-passcode' })).body
  assert.notEqual(reset.passcode, rotated.passcode)
  await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'pause' })
  await request(`/room-invitations/${rotated.slug}`, 404)
  await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'activate' })

  function exam(batchId, owner = organization._id) {
    return Homework.create({
      organizationId: owner, batchId, title: 'Test', type: 'class-test', startsAt: new Date(Date.now() - 60_000), durationMinutes: 60,
      questions: [{ type: 'boolean', prompt: 'Is this a test?', points: 1 }], createdBy: teacher._id,
    })
  }

  const [assigned, unassigned, program, privateExam, foreignExam] = await Promise.all([
    exam(regular._id), exam(other._id), exam(special._id), exam(privateRoom._id), exam(foreign._id, foreignOrg._id),
  ])
  await HomeworkSubmission.create({
    organizationId: organization._id, homeworkId: assigned._id, studentId: otherStudent._id,
    result: { score: 1, total: 1, answered: 1, pendingGrading: 0 },
  })
  assert.equal((await request(`/student/homework/${assigned._id}/practice`, 200, studentHeaders)).body.result, null)
  assert.equal((await request(`/student/homework/${assigned._id}/practice`, 200, otherHeaders)).body.result.score, 1)
  await request(`/student/homework/${program._id}/practice`, 200, studentHeaders)
  for (const item of [unassigned, privateExam, foreignExam]) {
    await request(`/student/homework/${item._id}/practice`, 404, studentHeaders)
  }
  await request(`/student/homework/${privateExam._id}/practice`, 401)
  const privateLesson = await LessonPlan.create({
    organizationId: organization._id, batchId: privateRoom._id, createdBy: teacher._id,
    date: '2026-12-30', startTime: '12:00', endTime: '13:00', title: 'Private lesson',
    chapter: 'One', topic: 'Grammar', discussion: 'Details',
  })
  await request(`/student/lesson-plans/${privateLesson._id}/materials/${privateLesson._id}`, 404, studentHeaders)

  const guestPath = `/room-invitations/${reset.slug}`
  await request(`${guestPath}/lessons`, 401)
  await request(`${guestPath}/verify`, 403, undefined, 'POST', { passcode: rotated.passcode })
  const verification = await request(`${guestPath}/verify`, 200, undefined, 'POST', { passcode: reset.passcode })
  assert.deepEqual(verification.body, { status: 'verified', expiresInMs: 3_600_000 })
  const guestCookie = { Cookie: verification.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ') }
  const privateDetailsPath = `${prefix}/${privateRoom._id}`
  assert.equal((await request(privateDetailsPath, 200, teacherHeaders)).body.uniqueParticipantCount, 1)
  await request(`${guestPath}/verify`, 200, guestCookie, 'POST', { passcode: reset.passcode })
  assert.equal((await request(privateDetailsPath, 200, teacherHeaders)).body.uniqueParticipantCount, 1)
  await request(`${guestPath}/verify`, 200, undefined, 'POST', { passcode: reset.passcode })
  assert.equal((await request(privateDetailsPath, 200, teacherHeaders)).body.uniqueParticipantCount, 2)
  const guestLessons = (await request(`${guestPath}/lessons`, 200, guestCookie)).body
  assert.deepEqual(guestLessons.map(({ _id }) => _id), [String(privateLesson._id)])
  await request(`${guestPath}/lessons/${privateLesson._id}/materials/${privateLesson._id}`, 404, guestCookie)
  await request(invitationPath, 200, teacherHeaders, 'PATCH', { action: 'reset-passcode' })
  await request(`${guestPath}/lessons`, 401, guestCookie)

  await enrollment.updateOne({ $set: { billingEndedBefore: '2026-12' } })
  await request(`/student/homework/${program._id}/practice`, 404, studentHeaders)
  await request(`/student/homework/${assigned._id}/practice`, 404, studentHeaders)
  assert.equal((await request('/student/portal', 200, studentHeaders)).body.classes.length, 0)

  for (const [accessPolicy, expected] of [
    [{ mode: 'all_registered' }, 200],
    [{ mode: 'selected_classes', allowedClasses: ['Class 5'] }, 404],
    [{ mode: 'selected_students', allowedStudentIds: [String(student._id)] }, 200],
    [{ mode: 'selected_students', allowedStudentIds: [String(otherStudent._id)] }, 404],
  ]) {
    await request(`${prefix}/${special._id}`, 200, teacherHeaders, 'PATCH', { accessPolicy })
    await request(`/student/homework/${program._id}/practice`, expected, studentHeaders)
  }
})
