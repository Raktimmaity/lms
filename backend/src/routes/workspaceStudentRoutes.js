import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import Membership from '../models/OrganizationMembership.js'
import Student, { studyFeedbackStatuses } from '../models/Student.js'
import User from '../models/User.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { deleteStudent } from '../utils/deleteStudent.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { billingMonth, enrollmentFees, isEnrollmentMonth, toPaise } from '../utils/feeCalendar.js'
import { accountUsername, decryptPhone, phoneHash, protectMobile, protectUsername } from '../utils/phoneProtection.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
import { studentWeakAreas } from '../utils/weakAreas.js'
import { batchAccessFields, batchCategoryFilter, classStudents } from '../utils/batchAccess.js'
import { literalSearch, mobile, name, objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const studentSchema = z.union([
  z.strictObject({ name, mobile, className: z.string().trim().min(1).max(80), batchId: objectId.optional() }),
  z.strictObject({ name, mobile, batchId: objectId }),
])
const studentEditSchema = z.strictObject({
  name,
  mobile,
  room: z.strictObject({ className: z.string().trim().min(1).max(80), batchId: objectId }).optional(),
})
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const studentQuery = pageQuery.extend({
  search: paging.search,
  batchId: objectId.optional(),
  className: z.string().trim().min(1).max(80).optional(),
  enrollmentId: objectId.optional(),
  feeHistory: z.literal('true').optional(),
  feeStatus: z.enum(['pending', 'paid', 'current', 'no-fee']).optional(),
})
const feedbackClassQuery = z.strictObject({ className: z.string().trim().min(1).max(80) })
const paymentSchema = z.strictObject({ billingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })
const feedbackSchema = z.strictObject({
  status: z.enum(studyFeedbackStatuses).nullable().optional(),
  note: z.string().trim().max(1000).optional(),
})
const classFeedbackSchema = z.strictObject({
  entries: z.array(feedbackSchema.extend({ studentId: objectId.transform((id) => id.toLowerCase()) })).min(1).max(15)
    .refine((entries) => new Set(entries.map(({ studentId }) => studentId)).size === entries.length, 'Submit each student once.'),
})
const temporaryPassword = 'nopass'

async function assertStudentPhoneAvailable(loginId, phone, userId, session) {
  if (await User.exists({
    ...(userId && { _id: { $ne: userId } }),
    $or: [{ username: accountUsername(loginId) }, { mobile: phone }],
  }).session(session)) {
    throw new ApiError(409, 'This phone number is already used by another account. Enter a unique student phone number.')
  }
}

function startRoomEnrollment({ assignment, batch, previous, firstBillingMonth }) {
  if (!previous) return new Enrollment({
    ...assignment, batchId: batch._id, batchName: batch.name,
    monthlyFee: toPaise(batch.monthlyFee ?? 0) / 100, firstBillingMonth,
  })
  if (previous.billingEndedBefore < firstBillingMonth) {
    previous.billingGaps.push({ from: previous.billingEndedBefore, before: firstBillingMonth })
  }
  previous.billingEndedBefore = undefined
  previous.exitReason = undefined
  return previous
}

async function createStudentLogin(student, passwordHash, session) {
  const loginId = decryptPhone(student.mobileEncrypted)
  const linkedUser = student.userId
    ? await User.findOne({ _id: student.userId, role: 'STUDENT' }).select('+tokenVersion').session(session)
    : null
  await assertStudentPhoneAvailable(loginId, student.mobile, linkedUser?._id, session)
  const credentials = {
    name: student.name, ...protectUsername(loginId), mobile: student.mobile, mobileEncrypted: student.mobileEncrypted, passwordHash,
    status: 'ACTIVE', mustChangePassword: true,
  }
  if (linkedUser) {
    linkedUser.set(credentials)
    linkedUser.$inc('tokenVersion', 1)
    await linkedUser.save({ session })
  } else {
    const [user] = await User.create([{ ...credentials, role: 'STUDENT' }], { session })
    student.userId = user._id
  }
  await student.save({ session })
  return { studentName: student.name, loginId, temporaryPassword }
}

router.get('/class-options', async (req, res) => {
  const { regularOnly, ...page } = parse(pageQuery.extend({ regularOnly: z.literal('true').optional() }), req.query)
  const category = regularOnly ? batchCategoryFilter('regular') : { batchType: { $ne: 'private' } }
  const classes = await paginate(Batch, { organizationId: req.organizationId, status: 'ACTIVE', ...category }, page, 'name className batchCode monthlyFee status schedule type batchType')
  res.json(new ApiResponse('Active classes retrieved', classes))
})

router.get('/students', async (req, res) => {
  const { search, batchId, className, enrollmentId, feeStatus, feeHistory, page, limit } = parse(studentQuery, req.query)
  const currentMonth = billingMonth()
  const filter = {
    organizationId: req.organizationId,
    billingEndedBefore: null,
    ...(batchId && { batchId }),
    ...(enrollmentId && { _id: enrollmentId }),
  }
  if (feeHistory && !className) throw new ApiError(400, 'Choose a class to view fees.')
  if (className) {
    filter.batchId = { $in: await Batch.distinct('_id', {
      ...(feeHistory ? activeRegularBatches(req.organizationId) : { organizationId: req.organizationId }),
      className, ...(batchId && { _id: batchId }),
    }) }
  }
  if (search) {
    const pattern = literalSearch(search)
    const number = mobile.safeParse(search)
    filter.studentId = { $in: await Student.distinct('_id', {
      organizationId: req.organizationId,
      $or: [{ name: pattern }, ...(number.success ? [{ mobile: phoneHash(number.data) }] : [])],
    }) }
  }
  const enrollments = feeStatus
    ? { items: await Enrollment.find(filter).sort({ createdAt: -1, _id: -1 }).lean() }
    : await paginate(Enrollment, filter, { page, limit })
  const populateRoster = (items) => Enrollment.populate(items, [
    { path: 'studentId', match: { organizationId: req.organizationId }, select: feeHistory ? 'name' : enrollmentId
      ? 'name mobileEncrypted userId status studyFeedback' : 'name mobileEncrypted userId status', options: { lean: true } },
    { path: 'batchId', match: { organizationId: req.organizationId }, select: 'name className batchCode status' },
  ])
  const [payments] = await Promise.all([
    FeePayment.find({
      organizationId: req.organizationId,
      enrollmentId: { $in: enrollments.items.map(({ _id }) => _id) },
      billingMonth: { $lt: currentMonth },
    }).select('enrollmentId billingMonth').lean(),
    feeStatus ? undefined : populateRoster(enrollments.items),
  ])
  const paidMonthsByEnrollment = new Map()
  for (const { enrollmentId, billingMonth } of payments) {
    const id = String(enrollmentId)
    if (!paidMonthsByEnrollment.has(id)) paidMonthsByEnrollment.set(id, [])
    paidMonthsByEnrollment.get(id).push(billingMonth)
  }
  let items = enrollments.items.map((item) => {
    const paidMonths = paidMonthsByEnrollment.get(String(item._id)) ?? []
    const fees = enrollmentFees(item, paidMonths, currentMonth, Boolean(enrollmentId || feeHistory))
    let status = 'no-fee'
    if (fees.pendingFees > 0) status = 'pending'
    else if (toPaise(item.monthlyFee) > 0) status = paidMonths.length ? 'paid' : 'current'
    return { ...item, ...fees, feeStatus: status }
  })
  let total = enrollments.total
  if (feeStatus) {
    items = items.filter((item) => item.feeStatus === feeStatus)
    total = items.length
    items = items.slice((page - 1) * limit, page * limit)
  }
  if (feeStatus) await populateRoster(items)
  if (feeHistory) {
    const roster = items.map(({ _id, studentId, feeHistory }) => ({
      _id, name: studentId?.name, feeHistory,
    }))
    return res.json(new ApiResponse('Fee roster retrieved', { items: roster, total, page, limit }))
  }
  for (const item of items) {
    if (!item.studentId) continue
    const { mobileEncrypted, ...student } = item.studentId
    item.studentId = { ...student, mobile: decryptPhone(mobileEncrypted) }
  }
  res.json(new ApiResponse('Students retrieved', { items, total, page, limit, billingMonth: currentMonth }))
})

router.post('/students', async (req, res) => {
  const values = parse(studentSchema, req.body)
  const studentName = values.name.replace(/\s+/gu, ' ')
  const firstBillingMonth = billingMonth()
  let passwordHash

  const result = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    if (values.className && !(await Membership.exists({
      organizationId, userId: req.user._id, status: 'ACTIVE', grades: values.className,
    }).session(session))) {
      throw new ApiError(400, 'Select a class from the classes you teach.')
    }

    const batches = await Batch.find({
      organizationId, status: 'ACTIVE', ...batchCategoryFilter('regular'),
      ...(values.className && { className: values.className }),
      ...(values.batchId && { _id: values.batchId }),
    }).select('name monthlyFee maxStudents').session(session).lean()
    if (!batches.length) throw new ApiError(404, values.batchId
      ? 'The selected room is unavailable for this class.' : 'There are no active regular rooms for this class.')

    const { mobile, mobileEncrypted } = protectMobile(values.mobile)
    const identity = { organizationId, nameKey: studentName.normalize('NFKC').toLowerCase(), mobile }
    const student = await Student.findOneAndUpdate(identity, { $setOnInsert: { name: studentName, mobileEncrypted } }, {
      session, upsert: true, returnDocument: 'after', runValidators: true,
    })
    if (student.status === 'BLOCKED') {
      throw new ApiError(409, 'Unblock this student before enrolling them in a class.')
    }
    const restoring = student.status === 'DELETED'
    const needsLogin = restoring || !student.userId
    if (needsLogin && !passwordHash) {
      // Hash only when issuing a login and overlap it with the remaining enrollment queries.
      passwordHash = bcrypt.hash(temporaryPassword, 12)
      void passwordHash.catch(() => {})
    }
    const assignment = { organizationId, studentId: student._id }
    const existing = await Enrollment.find({
      ...assignment, batchId: { $in: batches.map(({ _id }) => _id) },
    }).session(session)
    const byBatch = new Map(existing.map((enrollment) => [String(enrollment.batchId), enrollment]))
    const availableBatches = batches.filter(({ _id }) => {
      const previous = byBatch.get(String(_id))
      return !previous || previous.billingEndedBefore
    })
    if (!availableBatches.length) {
      throw new ApiError(409, values.batchId
        ? 'This student is already enrolled in the selected room.' : 'This student is already enrolled in every room for this class.')
    }

    const limited = availableBatches.filter(({ maxStudents }) => maxStudents)
    if (limited.length) {
      const counts = await Enrollment.aggregate([
        { $match: { organizationId, batchId: { $in: limited.map(({ _id }) => _id) }, billingEndedBefore: null } },
        { $group: { _id: '$batchId', total: { $sum: 1 } } },
      ]).session(session)
      const totals = new Map(counts.map(({ _id, total }) => [String(_id), total]))
      const full = limited.find(({ _id, maxStudents }) => (totals.get(String(_id)) ?? 0) >= maxStudents)
      if (full) throw new ApiError(409, `"${full.name}" has reached its student limit.`)
    }

    const enrollments = availableBatches.map((batch) => startRoomEnrollment({
      assignment, batch, previous: byBatch.get(String(batch._id)), firstBillingMonth,
    }))
    await Enrollment.bulkSave(enrollments, { session })

    if (restoring) student.status = 'ACTIVE'
    const credentials = needsLogin ? await createStudentLogin(student, await passwordHash, session) : undefined
    const saved = enrollments.map((enrollment) => enrollment.toJSON())
    const details = values.className ? { studentId: student._id, enrollments: saved } : saved[0]
    return { ...details, credentials, restored: restoring }
  })

  res.status(201).json(new ApiResponse('Student enrolled', result))
})

router.patch('/students/enrollments/:id', async (req, res) => {
  const enrollmentId = parse(objectId, req.params.id)
  const values = parse(studentEditSchema, req.body)
  const studentName = values.name.replace(/\s+/gu, ' ')
  const nameKey = studentName.normalize('NFKC').toLowerCase()
  const billingStart = billingMonth()

  const updated = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const enrollment = await Enrollment.findOne({ _id: enrollmentId, organizationId, billingEndedBefore: null }).session(session)
    if (!enrollment) throw new ApiError(404, 'Student enrollment not found.')
    const student = await Student.findOne({ _id: enrollment.studentId, organizationId, status: { $ne: 'DELETED' } }).session(session)
    if (!student) throw new ApiError(404, 'Student not found.')

    const phone = phoneHash(values.mobile)
    const phoneChanged = phone !== student.mobile
    if (await Student.exists({ organizationId, nameKey, mobile: phone, _id: { $ne: student._id } }).session(session)) {
      throw new ApiError(409, 'A student with this name and phone number already exists.')
    }

    let current = enrollment
    let batch
    if (values.room && !enrollment.batchId.equals(values.room.batchId)) {
      batch = await Batch.findOne({
        _id: values.room.batchId, className: values.room.className, organizationId, status: 'ACTIVE', ...batchCategoryFilter('regular'),
      }).select('name className monthlyFee maxStudents status').session(session).lean()
      if (!batch) throw new ApiError(404, 'The selected room is unavailable for this class.')

      const assignment = { organizationId, studentId: student._id }
      const previous = await Enrollment.findOne({ ...assignment, batchId: batch._id }).session(session)
      if (previous && !previous.billingEndedBefore) {
        current = previous
      } else {
        if (batch.maxStudents && await Enrollment.countDocuments({
          organizationId, batchId: batch._id, billingEndedBefore: null,
        }).session(session) >= batch.maxStudents) {
          throw new ApiError(409, 'The selected room has reached its student limit.')
        }
        current = startRoomEnrollment({ assignment, batch, previous, firstBillingMonth: billingStart })
      }

      enrollment.billingEndedBefore = billingStart
      await Enrollment.bulkSave([enrollment, current], { session })
    } else {
      batch = await Batch.findOne({ _id: enrollment.batchId, organizationId }).select('name className status').session(session).lean()
    }

    const phoneChanges = phoneChanged ? protectMobile(values.mobile) : {}
    if (phoneChanged) await assertStudentPhoneAvailable(values.mobile, phone, student.userId, session)
    if (student.userId && (phoneChanged || student.name !== studentName)) {
      const accountChanges = {
        $set: { name: studentName, ...(phoneChanged && { ...phoneChanges, ...protectUsername(values.mobile) }) },
        ...(phoneChanged && { $inc: { tokenVersion: 1 } }),
      }
      const account = await User.updateOne({ _id: student.userId, role: 'STUDENT' }, accountChanges, { session, runValidators: true })
      if (!account.matchedCount) throw new ApiError(409, 'The linked student login is unavailable.')
    }
    student.set({ name: studentName, nameKey, ...phoneChanges })
    await student.save({ session })

    return {
      _id: current._id, batchId: batch, batchName: current.batchName, monthlyFee: current.monthlyFee,
      studentId: { _id: student._id, name: student.name, mobile: values.mobile, status: student.status, userId: student.userId },
    }
  })

  res.json(new ApiResponse('Student updated', updated))
})

router.post('/students/:studentId/login', async (req, res) => {
  const id = parse(objectId, req.params.studentId)
  const passwordHash = await bcrypt.hash(temporaryPassword, 12)
  const credentials = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const student = await Student.findOne({ _id: id, organizationId, status: { $nin: ['BLOCKED', 'DELETED'] } }).session(session)
    if (!student) throw new ApiError(404, 'Student not found.')
    if (student.userId) throw new ApiError(409, 'This student already has a login.')
    return createStudentLogin(student, passwordHash, session)
  })
  res.status(201).json(new ApiResponse('Student login created', credentials))
})

router.post('/students/:studentId/reset-password', async (req, res) => {
  const id = parse(objectId, req.params.studentId)
  const password = randomBytes(12).toString('base64url')
  const passwordHash = await bcrypt.hash(password, 12)
  const credentials = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const student = await Student.findOne({ _id: id, organizationId, status: 'ACTIVE' })
      .select('name mobileEncrypted userId').session(session)
    if (!student?.userId) throw new ApiError(404, 'Active student login not found.')
    const account = await User.updateOne({
      _id: student.userId, role: 'STUDENT', status: 'ACTIVE',
    }, {
      $set: { passwordHash, mustChangePassword: true },
      $inc: { tokenVersion: 1 },
    }, { session })
    if (!account.matchedCount) throw new ApiError(409, 'The student login is unavailable.')
    return { studentName: student.name, loginId: decryptPhone(student.mobileEncrypted), temporaryPassword: password }
  })
  res.set('Cache-Control', 'no-store').json(new ApiResponse('Student password reset', credentials))
})

async function updateStudentStatus(req, res, status) {
  const id = parse(objectId, req.params.studentId)
  await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const student = await Student.findOne({ _id: id, organizationId, status: { $ne: 'DELETED' } }).session(session)
    if (!student) throw new ApiError(404, 'Student not found.')
    student.status = status
    await student.save({ session })
    if (student.userId) {
      await User.updateOne({ _id: student.userId, role: 'STUDENT' }, {
        $set: { status: status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE' },
        $inc: { tokenVersion: 1 },
      }, { session })
    }
  })
  res.json(new ApiResponse('Student status updated', { status }))
}

router.patch('/students/:studentId/status', (req, res) => {
  const { status } = parse(z.strictObject({ status: z.enum(['ACTIVE', 'BLOCKED']) }), req.body)
  return updateStudentStatus(req, res, status)
})

async function classFeedbackRoster(organizationId, batchId, session = null, fields) {
  const batch = await Batch.findOne({ _id: batchId, organizationId, status: 'ACTIVE' })
    .select(batchAccessFields).session(session).lean()
  if (!batch) throw new ApiError(404, 'Choose an active class.')
  return { batch, students: await classStudents(batch, session, fields) }
}

function activeRegularBatches(organizationId) {
  return { organizationId, status: 'ACTIVE', ...batchCategoryFilter('regular') }
}

const promotionFields = {
  className: feedbackClassQuery.shape.className,
  studentIds: z.array(objectId.transform((id) => id.toLowerCase())).min(1),
}
const promotionSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...promotionFields, action: z.literal('promote'), destinationId: objectId, destinationClass: promotionFields.className }),
  z.strictObject({ ...promotionFields, action: z.literal('left') }),
])

async function sourceEnrollments(organizationId, className, session = null) {
  const ids = await Batch.distinct('_id', { ...activeRegularBatches(organizationId), className }).session(session)
  return { organizationId, batchId: { $in: ids }, billingEndedBefore: null }
}

router.get('/promotions', async (req, res) => {
  const { className } = parse(feedbackClassQuery, req.query)
  const filter = await sourceEnrollments(req.organizationId, className)
  const ids = await Enrollment.distinct('studentId', filter)
  const students = await Student.find({
    organizationId: req.organizationId, _id: { $in: ids }, status: { $ne: 'DELETED' },
  }).select('name status').sort({ name: 1, _id: 1 }).lean()
  res.json(new ApiResponse('Class roster retrieved', students))
})

router.post('/promotions', async (req, res) => {
  const values = parse(promotionSchema, req.body)
  const studentIds = [...new Set(values.studentIds)]
  const count = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const filter = await sourceEnrollments(organizationId, values.className, session)
    filter.studentId = { $in: studentIds }
    const enrolled = await Enrollment.distinct('studentId', filter).session(session)
    const eligible = await Student.countDocuments({
      organizationId, _id: { $in: enrolled }, status: { $ne: 'DELETED' },
    }).session(session)
    if (eligible !== studentIds.length) throw new ApiError(409, 'The class list changed. Refresh and select the students again.')

    const month = billingMonth()
    if (values.action === 'promote') {
      if (values.destinationClass === values.className) throw new ApiError(400, 'Choose a different class.')
      const batch = await Batch.findOne({
        ...activeRegularBatches(organizationId), _id: values.destinationId, className: values.destinationClass,
      }).select('name monthlyFee maxStudents').session(session).lean()
      if (!batch) throw new ApiError(404, 'The destination class is unavailable.')
      const destination = { organizationId, batchId: batch._id }
      const previous = await Enrollment.find({ ...destination, studentId: filter.studentId }).session(session)
      const byStudent = new Map(previous.map((entry) => [String(entry.studentId), entry]))
      const additions = studentIds.filter((id) => !byStudent.has(id) || byStudent.get(id).billingEndedBefore)
      if (batch.maxStudents && additions.length) {
        const occupied = await Enrollment.countDocuments({ ...destination, billingEndedBefore: null }).session(session)
        if (occupied + additions.length > batch.maxStudents) {
          throw new ApiError(409, 'The destination has only ' + Math.max(0, batch.maxStudents - occupied) + ' seats available.')
        }
      }
      if (additions.length) {
        const enrollments = additions.map((studentId) => startRoomEnrollment({
          assignment: { organizationId, studentId }, batch, previous: byStudent.get(studentId), firstBillingMonth: month,
        }))
        await Enrollment.bulkSave(enrollments, { session })
      }
    }
    await Enrollment.updateMany(filter, { $set: {
      billingEndedBefore: month, exitReason: values.action === 'promote' ? 'promoted' : 'left',
    } }, { session })
    return enrolled.length
  })
  res.json(new ApiResponse('Class enrollment updated', { count }))
})

async function academicClassRoster(organizationId, className, session = null, fields = '_id', studentId) {
  const roomIds = await Batch.distinct('_id', { ...activeRegularBatches(organizationId), className }).session(session)
  if (!roomIds.length) throw new ApiError(404, 'Choose a class with an active regular room.')
  const studentIds = await Enrollment.distinct('studentId', {
    organizationId, batchId: { $in: roomIds }, billingEndedBefore: null, ...(studentId && { studentId }),
  }).session(session)
  return Student.find({ organizationId, _id: { $in: studentIds }, status: 'ACTIVE', userId: { $ne: null } })
    .select(fields).sort({ name: 1, _id: 1 }).session(session).lean()
}

async function saveStudyFeedback(organizationId, entries, session) {
  const scope = { organizationId, status: { $ne: 'DELETED' } }
  const students = await Student.find({ ...scope, _id: { $in: entries.map(({ studentId }) => studentId) } })
    .select('studyFeedback').session(session).lean()
  const byId = new Map(students.map((student) => [String(student._id), student]))
  const operations = []
  const notified = []
  const updatedAt = new Date()
  const saved = entries.map((entry) => {
    const student = byId.get(entry.studentId)
    if (!student) throw new ApiError(404, 'Student not found.')
    const previous = student.studyFeedback
    const status = entry.status === undefined ? previous?.status ?? null : entry.status
    const note = entry.note ?? previous?.note ?? ''
    if (!status && !note) throw new ApiError(400, 'Enter a feedback note or choose a study status.')
    if (status === (previous?.status ?? null) && note === (previous?.note ?? '')) {
      return { studentId: entry.studentId, studyFeedback: previous }
    }

    const studyFeedback = { status, note, updatedAt }
    operations.push({ updateOne: { filter: { ...scope, _id: student._id }, update: { $set: { studyFeedback } } } })
    notified.push(student._id)
    return { studentId: entry.studentId, studyFeedback }
  })
  if (operations.length) {
    await Student.bulkWrite(operations, { session })
    await recordStudentNotification({
      organizationId, studentIds: notified, title: 'New study feedback', view: 'study-feedback',
    }, session)
  }
  return { items: saved, notified: notified.length }
}

router.get(['/study-feedback/classes', '/fees/classes', '/student-progress/classes'], async (req, res) => {
  const classes = await Batch.distinct('className', {
    ...activeRegularBatches(req.organizationId), className: { $type: 'string', $ne: '' },
  })
  classes.sort((first, second) => first.localeCompare(second, undefined, { numeric: true }))
  res.json(new ApiResponse('Regular classes retrieved', classes))
})

router.get('/student-progress', async (req, res) => {
  const { className } = parse(feedbackClassQuery, req.query)
  const students = await academicClassRoster(req.organizationId, className, null, 'name')
  res.json(new ApiResponse('Class roster retrieved', { className, students }))
})

router.get('/student-progress/:studentId', async (req, res) => {
  const { className } = parse(feedbackClassQuery, req.query)
  const studentId = parse(objectId, req.params.studentId)
  const [student] = await academicClassRoster(req.organizationId, className, null, 'name', studentId)
  if (!student) throw new ApiError(404, 'This student is not enrolled in the selected class.')
  const areas = await studentWeakAreas(req.organizationId, student._id)
  res.json(new ApiResponse('Student progress retrieved', { student, ...areas }))
})

router.get('/study-feedback', async (req, res) => {
  const { className } = parse(feedbackClassQuery, req.query)
  const students = await academicClassRoster(req.organizationId, className, null, 'name studyFeedback')
  res.json(new ApiResponse('Class feedback retrieved', { className, students }))
})

async function saveRosterFeedback(organizationId, students, entries, session) {
  const eligible = new Set(students.map(({ _id }) => String(_id)))
  if (entries.some(({ studentId }) => !eligible.has(studentId))) {
    throw new ApiError(409, 'The class roster changed. Reopen the class before submitting feedback.')
  }
  return saveStudyFeedback(organizationId, entries, session)
}

router.patch('/study-feedback', async (req, res) => {
  const { className } = parse(feedbackClassQuery, req.query)
  const { entries } = parse(classFeedbackSchema, req.body)
  const result = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const students = await academicClassRoster(organizationId, className, session)
    return saveRosterFeedback(organizationId, students, entries, session)
  })
  res.json(new ApiResponse('Class feedback saved', result))
})

router.get('/batches/:batchId/study-feedback', async (req, res) => {
  const batchId = parse(objectId, req.params.batchId)
  const organizationId = req.organizationId
  const { batch, students } = await classFeedbackRoster(organizationId, batchId, null, 'name studyFeedback')
  students.sort((first, second) => first.name.localeCompare(second.name) || String(first._id).localeCompare(String(second._id)))
  res.json(new ApiResponse('Class feedback retrieved', { className: batch.name, students }))
})

router.patch('/batches/:batchId/study-feedback', async (req, res) => {
  const batchId = parse(objectId, req.params.batchId)
  const { entries } = parse(classFeedbackSchema, req.body)
  const result = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const { students } = await classFeedbackRoster(organizationId, batchId, session)
    return saveRosterFeedback(organizationId, students, entries, session)
  })
  res.json(new ApiResponse('Class feedback saved', result))
})

router.patch('/students/:studentId/study-feedback', async (req, res) => {
  const studentId = parse(objectId, req.params.studentId).toLowerCase()
  const changes = parse(feedbackSchema, req.body)
  const { items } = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    return saveStudyFeedback(organizationId, [{ studentId, ...changes }], session)
  })
  res.json(new ApiResponse('Study feedback saved', items[0].studyFeedback))
})

router.delete('/students/:studentId', async (req, res) => {
  await deleteStudent(req.organizationId, req.user._id, parse(objectId, req.params.studentId))
  res.json(new ApiResponse('Student permanently deleted'))
})

router.post('/students/:enrollmentId/payments', async (req, res) => {
  const enrollmentId = parse(objectId, req.params.enrollmentId)
  const { billingMonth: period } = parse(paymentSchema, req.body)
  const payment = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const enrollment = await Enrollment.findOne({ _id: enrollmentId, organizationId }).session(session)
    if (!enrollment) throw new ApiError(404, 'Enrollment not found.')

    const paidAt = new Date()
    const collectionMonth = billingMonth(paidAt)
    const amountPaise = toPaise(enrollment.monthlyFee)
    if (!amountPaise || period >= collectionMonth || !isEnrollmentMonth(enrollment, period)) {
      throw new ApiError(400, 'There is no fee due for that month.')
    }
    const charge = { organizationId, enrollmentId, billingMonth: period }
    if (await FeePayment.exists(charge).session(session)) {
      throw new ApiError(409, 'Payment for this month is already recorded.')
    }
    const [created] = await FeePayment.create([{
      ...charge, amountPaise, collectionMonth, paidAt, recordedBy: req.user._id,
    }], { session })
    return created
  })

  res.status(201).json(new ApiResponse('Payment recorded', payment))
})

export default router
