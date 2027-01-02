import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import mongoose from 'mongoose'
import createApp from '../src/app.js'
import { sessionTools } from '../src/middleware/auth.js'
import DeviceSession from '../src/models/DeviceSession.js'
import Batch from '../src/models/Batch.js'
import Enrollment from '../src/models/Enrollment.js'
import FeePayment from '../src/models/FeePayment.js'
import Homework from '../src/models/Homework.js'
import HomeworkSubmission from '../src/models/HomeworkSubmission.js'
import LessonDoubt from '../src/models/LessonDoubt.js'
import LessonPlan from '../src/models/LessonPlan.js'
import Organization from '../src/models/Organization.js'
import OrganizationFileCleanup from '../src/models/OrganizationFileCleanup.js'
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
  const simultaneousSchedule = [{ weekday: 'MONDAY', startTime: '15:00', endTime: '16:00' }]
  for (const className of ['Class 5', 'Class 6']) {
    await request(prefix, 201, teacherHeaders, 'POST', {
      name: `${className} English`, type: 'REGULAR', batchType: 'regular', className, schedule: simultaneousSchedule,
    })
  }
  await request(prefix, 400, teacherHeaders, 'POST', {
    name: 'Overlapping lessons', type: 'REGULAR', batchType: 'regular', className: 'Class 5',
    schedule: [...simultaneousSchedule, { weekday: 'MONDAY', startTime: '15:30', endTime: '16:30' }],
  })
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
  const homeworkRooms = (await request(workspace + '/homework/classes?kind=class-test', 200, teacherHeaders)).body.items
  assert.equal(homeworkRooms.find(({ _id }) => _id === String(regular._id)).className, 'Class 5')
  assert.equal(homeworkRooms.find(({ _id }) => _id === String(special._id)).batchType, 'special')
  assert.ok(homeworkRooms.every(({ batchType }) => batchType !== 'private'))
  const classTestsList = await request(`${workspace}/homework?kind=class-test&batchId=${regular._id}&page=1`, 200, teacherHeaders)
  assert.equal(classTestsList.headers.get('x-lms-cache-ttl'), '60000')
  assert.deepEqual(classTestsList.body.items.map(({ _id, submissionCount }) => [_id, submissionCount]), [[String(assigned._id), 1]])
  const submissionsList = await request(`${workspace}/homework/${assigned._id}/submissions?page=1`, 200, teacherHeaders)
  assert.equal(submissionsList.headers.get('x-lms-cache-ttl'), '60000')
  assert.equal(submissionsList.body.submittedTotal, 1)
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
  assert.deepEqual((await request(`${workspace}/students?enrollmentId=${enrollment._id}`, 200, teacherHeaders)).body.items, [])
  await request(`${workspace}/students?archived=true`, 400, teacherHeaders)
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

  const foundation = { ...batchFixture, organizationId: organization._id, className: 'Foundation' }
  const foundationA = await Batch.create({ ...foundation, batchCode: 'FOUNDATION-A', name: 'Foundation A' })
  const foundationB = await Batch.create({ ...foundation, batchCode: 'FOUNDATION-B', name: 'Foundation B', maxStudents: 1 })
  await Batch.create({ ...foundation, batchCode: 'FOUNDATION-C', name: 'Inactive Foundation', status: 'INACTIVE' })
  await Batch.create({ ...foundation, organizationId: foreignOrg._id, batchCode: 'FOUNDATION-A', name: 'Foreign Foundation' })

  const foundationStudent = { name: 'Foundation Student', mobile: '9876543210', className: 'Foundation' }
  const joined = (await request(workspace + '/students', 201, teacherHeaders, 'POST', foundationStudent)).body
  assert.deepEqual(new Set(joined.enrollments.map(({ batchId }) => batchId)), new Set([String(foundationA._id), String(foundationB._id)]))
  assert.ok(joined.credentials)
  const matchingStudents = (await request(`${workspace}/students?className=Foundation`, 200, teacherHeaders)).body.items
  assert.deepEqual(new Set(matchingStudents.map(({ _id }) => _id)), new Set(joined.enrollments.map(({ _id }) => _id)))
  assert.ok(matchingStudents.every(({ batchId }) => batchId.className === 'Foundation'))
  const matchingRoom = (await request(`${workspace}/students?className=Foundation&batchId=${foundationA._id}`, 200, teacherHeaders)).body.items
  assert.deepEqual(matchingRoom.map(({ batchId }) => batchId._id), [String(foundationA._id)])
  assert.deepEqual((await request(`${workspace}/students?className=Foundation&batchId=${other._id}`, 200, teacherHeaders)).body.items, [])
  await request(workspace + '/students', 409, teacherHeaders, 'POST', foundationStudent)
  await request(workspace + '/students', 409, teacherHeaders, 'POST', { ...foundationStudent, name: 'Room Full', mobile: '9876543211' })
  assert.equal(await Student.exists({ organizationId: organization._id, nameKey: 'room full' }), null)

  const oldEnrollment = joined.enrollments.find(({ batchId }) => batchId === String(foundationA._id))
  await Enrollment.updateOne({ _id: oldEnrollment._id }, { $set: { billingEndedBefore: oldEnrollment.firstBillingMonth } })
  const foundationD = await Batch.create({ ...foundation, batchCode: 'FOUNDATION-D', name: 'Foundation D' })
  const rejoined = (await request(workspace + '/students', 201, teacherHeaders, 'POST', foundationStudent)).body
  assert.deepEqual(new Set(rejoined.enrollments.map(({ batchId }) => batchId)), new Set([String(foundationA._id), String(foundationD._id)]))
  assert.equal(rejoined.enrollments.find(({ batchId }) => batchId === String(foundationA._id))._id, oldEnrollment._id)
  assert.equal(rejoined.credentials, undefined)

  const profile = { organizationName: 'Updated tuition', teacherName: 'Updated teacher', email: 'teacher@example.com', primarySubject: 'Mathematics' }
  await request(`/organization/workspaces/${foreignOrg._id}/profile`, 403, teacherHeaders, 'PATCH', profile)
  await request(workspace + '/profile', 403, studentHeaders, 'PATCH', profile)
  const updated = (await request(workspace + '/profile', 200, teacherHeaders, 'PATCH', profile)).body
  assert.equal(updated.teacher.name, profile.teacherName)
  assert.equal(updated.teacher.email, profile.email)
  assert.equal(updated.workspace.name, profile.organizationName)
  assert.equal(updated.workspace.primarySubject, profile.primarySubject)
  const [updatedWorkspace] = (await request('/organization/workspaces', 200, teacherHeaders)).body
  assert.equal(updatedWorkspace.name, profile.organizationName)
  assert.equal(updatedWorkspace.primarySubject, profile.primarySubject)

  const feedbackPath = `${prefix}/${foundationA._id}/study-feedback`
  const feedbackRoster = await request(feedbackPath, 200, teacherHeaders)
  assert.equal(feedbackRoster.headers.get('x-lms-cache-ttl'), '60000')
  assert.deepEqual(feedbackRoster.body.students.map(({ _id }) => _id), [joined.studentId])
  await request(feedbackPath, 200, teacherHeaders, 'PATCH', {
    entries: [{ studentId: joined.studentId, status: 'STUDYING', note: 'Good work.' }],
  })
  const refreshedFeedback = await request(feedbackPath, 200, teacherHeaders)
  assert.equal(refreshedFeedback.body.students[0].studyFeedback.note, 'Good work.')

  await Enrollment.create({
    organizationId: organization._id, studentId: otherStudent._id, batchId: foundationD._id, monthlyFee: 0, firstBillingMonth: '2026-01',
  })
  const feedbackClasses = (await request(workspace + '/study-feedback/classes', 200, teacherHeaders)).body
  assert.deepEqual(feedbackClasses, ['Class 5', 'Class 6', 'Foundation'])
  const gradeFeedbackPath = workspace + '/study-feedback?className=Foundation'
  const gradeRoster = await request(gradeFeedbackPath, 200, teacherHeaders)
  assert.equal(gradeRoster.headers.get('x-lms-cache-ttl'), '60000')
  assert.equal(gradeRoster.body.className, 'Foundation')
  assert.equal(gradeRoster.body.students.length, 2)
  assert.deepEqual(new Set(gradeRoster.body.students.map(({ _id }) => _id)), new Set([joined.studentId, String(otherStudent._id)]))
  await request(gradeFeedbackPath, 200, teacherHeaders, 'PATCH', {
    entries: [{ studentId: String(otherStudent._id), note: 'Keep practicing.' }],
  })
  const gradeFeedback = (await request(gradeFeedbackPath, 200, teacherHeaders)).body
  assert.equal(gradeFeedback.students.find(({ _id }) => _id === String(otherStudent._id)).studyFeedback.note, 'Keep practicing.')

  const foundationLesson = await LessonPlan.create({
    organizationId: organization._id, batchId: foundationA._id, createdBy: teacher._id,
    date: '2026-12-30', startTime: '12:00', endTime: '13:00', title: 'Foundation lesson',
    chapter: 'One', topic: 'Grammar', discussion: 'Details',
  })
  const doubtFields = {
    organizationId: organization._id, teacherId: teacher._id, lessonPlanId: foundationLesson._id,
    className: foundationA.name, lessonTitle: foundationLesson.title, topic: foundationLesson.topic,
    lessonDate: foundationLesson.date, question: 'What is the answer?',
  }
  const doubt = await LessonDoubt.create({ ...doubtFields, studentId: joined.studentId, studentName: foundationStudent.name })
  const legacyStudent = await Student.create({
    organizationId: organization._id, status: 'DELETED', name: 'Legacy', nameKey: 'legacy', mobile: 'legacy', mobileEncrypted: 'unused',
  })
  await LessonDoubt.create({ ...doubtFields, studentId: legacyStudent._id, studentName: legacyStudent.name })

  const firstDoubtsRead = await request(workspace + '/doubts?className=Foundation', 200, teacherHeaders)
  assert.equal(firstDoubtsRead.headers.get('x-lms-cache-ttl'), '60000')
  const cachedDoubtsRead = await request(workspace + '/doubts?className=Foundation', 200, teacherHeaders)
  assert.deepEqual(cachedDoubtsRead.body, firstDoubtsRead.body)
  const inbox = cachedDoubtsRead.body
  assert.deepEqual(inbox.classes, ['Foundation'])
  assert.deepEqual(inbox.items.map(({ _id, classLabel }) => [_id, classLabel]), [[String(doubt._id), 'Foundation']])
  const deletedStudent = await Student.findById(joined.studentId).lean()
  const deletedAccount = await User.findById(deletedStudent.userId).select('+tokenVersion')
  await sessions.create(deletedAccount, organization)
  assert.equal(await DeviceSession.countDocuments({ userId: deletedStudent.userId }), 1)
  const deletedPayment = await FeePayment.create({
    organizationId: organization._id, enrollmentId: joined.enrollments[0]._id,
    billingMonth: '2026-01', collectionMonth: '2026-02', amountPaise: 1000, paidAt: new Date(), recordedBy: teacher._id,
  })
  const submittedFile = 'test/student-submission'
  await HomeworkSubmission.create({
    organizationId: organization._id, studentId: joined.studentId, homeworkId: assigned._id,
    file: { publicId: submittedFile, format: 'pdf', name: 'submission.pdf', size: 10 },
  })
  const studentPath = `${workspace}/students/${joined.studentId}`
  await request(studentPath + '/status', 200, teacherHeaders, 'PATCH', { status: 'BLOCKED' })
  assert.equal((await Student.findById(joined.studentId)).status, 'BLOCKED')
  await request(studentPath + '/status', 200, teacherHeaders, 'PATCH', { status: 'ACTIVE' })
  assert.equal((await Student.findById(joined.studentId)).status, 'ACTIVE')
  await request(`${workspace}/students/${joined.studentId}`, 200, teacherHeaders, 'DELETE')
  assert.equal(await Student.findById(joined.studentId), null)
  assert.equal(await User.findById(deletedStudent.userId), null)
  assert.equal(await DeviceSession.countDocuments({ userId: deletedStudent.userId }), 0)
  assert.equal(await FeePayment.findById(deletedPayment._id), null)
  assert.equal(await Enrollment.countDocuments({ studentId: joined.studentId }), 0)
  assert.equal(await HomeworkSubmission.countDocuments({ studentId: joined.studentId }), 0)
  assert.ok(await OrganizationFileCleanup.exists({ publicId: submittedFile }))
  assert.ok(await Student.exists({ _id: otherStudent._id }))
  assert.equal(await LessonDoubt.countDocuments({ organizationId: organization._id, studentId: joined.studentId }), 0)
  assert.deepEqual((await request(workspace + '/doubts?className=Foundation', 200, teacherHeaders)).body.items, [])

  const singleRoomStudent = { name: 'Single Room', mobile: '9876543212', className: 'Foundation' }
  await request(workspace + '/students', 404, teacherHeaders, 'POST', { ...singleRoomStudent, batchId: other._id })
  const singleRoom = (await request(workspace + '/students', 201, teacherHeaders, 'POST', {
    ...singleRoomStudent, batchId: foundationA._id,
  })).body
  assert.deepEqual(singleRoom.enrollments.map(({ batchId }) => batchId), [String(foundationA._id)])

  const originalEnrollmentId = singleRoom.enrollments[0]._id
  const editPath = `${workspace}/students/enrollments/${originalEnrollmentId}`
  const loginBefore = await User.findOne({ role: 'STUDENT', name: singleRoomStudent.name }).select('+tokenVersion +passwordHash').lean()
  const amendedStudent = { name: 'Updated Student', mobile: '9876543213', room: { className: 'Class 6', batchId: other._id } }
  const edited = (await request(editPath, 200, teacherHeaders, 'PATCH', amendedStudent)).body
  assert.notEqual(edited._id, originalEnrollmentId)
  assert.equal(edited.batchId._id, String(other._id))
  assert.equal(edited.studentId.name, amendedStudent.name)
  assert.equal(edited.studentId.mobile, amendedStudent.mobile)
  assert.ok((await Enrollment.findById(originalEnrollmentId)).billingEndedBefore)
  const loginAfter = await User.findById(loginBefore._id).select('+tokenVersion +passwordHash').lean()
  assert.notEqual(loginAfter.username, loginBefore.username)
  assert.equal(loginAfter.tokenVersion, loginBefore.tokenVersion + 1)
  assert.equal(loginAfter.passwordHash, loginBefore.passwordHash)
})
