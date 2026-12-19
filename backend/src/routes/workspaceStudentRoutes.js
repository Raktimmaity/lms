import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import Student, { studyFeedbackStatuses } from '../models/Student.js'
import User from '../models/User.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { billingMonth, enrollmentFees, isEnrollmentMonth, toPaise } from '../utils/feeCalendar.js'
import { accountUsername, decryptPhone, phoneHash, protectMobile, protectUsername } from '../utils/phoneProtection.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
import { batchCategoryFilter } from '../utils/batchAccess.js'
import { classStudentIds } from '../utils/studentWorkspace.js'
import { literalSearch, mobile, name, objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const studentSchema = z.strictObject({ name, mobile, batchId: objectId })
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const studentQuery = pageQuery.extend({
  archived: z.enum(['true', 'false']).default('false'),
  search: paging.search,
  batchId: objectId.optional(),
  enrollmentId: objectId.optional(),
  feeStatus: z.enum(['pending', 'paid', 'current', 'no-fee']).optional(),
})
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

async function createStudentLogin(student, passwordHash, session) {
  const loginId = decryptPhone(student.mobileEncrypted)
  const linkedUser = student.userId
    ? await User.findOne({ _id: student.userId, role: 'STUDENT' }).select('+tokenVersion').session(session)
    : null
  if (await User.exists({
    ...(linkedUser && { _id: { $ne: linkedUser._id } }),
    $or: [{ username: accountUsername(loginId) }, { mobile: student.mobile }],
  }).session(session)) {
    throw new ApiError(409, 'This phone number is already used by another account. Enter a unique student phone number.')
  }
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
  const classes = await paginate(Batch, { organizationId: req.organizationId, status: 'ACTIVE', ...category }, page, 'name className batchCode monthlyFee status schedule')
  res.json(new ApiResponse('Active classes retrieved', classes))
})

router.get('/students', async (req, res) => {
  const { archived, search, batchId, enrollmentId, feeStatus, page, limit } = parse(studentQuery, req.query)
  const currentMonth = billingMonth()
  const filter = {
    organizationId: req.organizationId,
    billingEndedBefore: archived === 'true' ? { $ne: null } : null,
    ...(batchId && { batchId }),
    ...(enrollmentId && { _id: enrollmentId }),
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
  const payments = await FeePayment.find({
    organizationId: req.organizationId,
    enrollmentId: { $in: enrollments.items.map(({ _id }) => _id) },
    billingMonth: { $lt: currentMonth },
  }).select('enrollmentId billingMonth').lean()
  const paidMonthsByEnrollment = new Map()
  for (const { enrollmentId, billingMonth } of payments) {
    const id = String(enrollmentId)
    if (!paidMonthsByEnrollment.has(id)) paidMonthsByEnrollment.set(id, [])
    paidMonthsByEnrollment.get(id).push(billingMonth)
  }
  let items = enrollments.items.map((item) => {
    const paidMonths = paidMonthsByEnrollment.get(String(item._id)) ?? []
    const fees = enrollmentFees(item, paidMonths, currentMonth, Boolean(enrollmentId))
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
  await Enrollment.populate(items, [
    { path: 'studentId', match: { organizationId: req.organizationId }, select: enrollmentId
      ? 'name mobileEncrypted userId status studyFeedback' : 'name mobileEncrypted userId status', options: { lean: true } },
    { path: 'batchId', match: { organizationId: req.organizationId }, select: 'name batchCode status' },
  ])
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
  const passwordHash = await bcrypt.hash(temporaryPassword, 12)

  const result = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const batch = await Batch.findOne({ _id: values.batchId, organizationId, status: 'ACTIVE', ...batchCategoryFilter('regular') }).session(session)
    if (!batch) throw new ApiError(404, 'Select an active class in this organization.')

    const { mobile, mobileEncrypted } = protectMobile(values.mobile)
    const identity = { organizationId, nameKey: studentName.normalize('NFKC').toLowerCase(), mobile }
    const student = await Student.findOneAndUpdate(identity, { $setOnInsert: { name: studentName, mobileEncrypted } }, {
      session, upsert: true, returnDocument: 'after', runValidators: true,
    })
    if (student.status === 'BLOCKED') {
      throw new ApiError(409, 'Unblock this student before enrolling them in a class.')
    }
    const restoring = student.status === 'DELETED'
    const assignment = { organizationId, studentId: student._id, batchId: batch._id }
    const previous = await Enrollment.findOne(assignment).session(session)
    if (previous && !previous.billingEndedBefore) {
      throw new ApiError(409, 'This student is already enrolled in that class.')
    }
    if (batch.maxStudents && await Enrollment.countDocuments({
      organizationId, batchId: batch._id, billingEndedBefore: null,
    }).session(session) >= batch.maxStudents) {
      throw new ApiError(409, 'That class has reached its student limit.')
    }

    const enrollment = previous ?? new Enrollment({
      ...assignment, batchName: batch.name, monthlyFee: toPaise(batch.monthlyFee ?? 0) / 100, firstBillingMonth,
    })
    if (previous) {
      if (previous.billingEndedBefore < firstBillingMonth) {
        enrollment.billingGaps.push({ from: previous.billingEndedBefore, before: firstBillingMonth })
      }
      enrollment.billingEndedBefore = undefined
    }
    await enrollment.save({ session })

    if (restoring) student.status = 'ACTIVE'
    const credentials = restoring || !student.userId ? await createStudentLogin(student, passwordHash, session) : undefined
    return { ...enrollment.toJSON(), credentials, restored: restoring }
  })

  res.status(201).json(new ApiResponse('Student enrolled. Monthly fee set from the class rate.', result))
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
    if (status === 'DELETED') {
      await Enrollment.updateMany({ organizationId, studentId: id, billingEndedBefore: null }, {
        $set: { billingEndedBefore: billingMonth() },
      }, { session })
    }
  })
  res.json(new ApiResponse(status === 'DELETED' ? 'Student deleted' : 'Student status updated', { status }))
}

router.patch('/students/:studentId/status', (req, res) => {
  const { status } = parse(z.strictObject({ status: z.enum(['ACTIVE', 'BLOCKED']) }), req.body)
  return updateStudentStatus(req, res, status)
})

async function classFeedbackRoster(organizationId, batchId, session = null) {
  const batch = await Batch.findOne({ _id: batchId, organizationId, status: 'ACTIVE' })
    .select('name').session(session).lean()
  if (!batch) throw new ApiError(404, 'Choose an active class.')
  const studentIds = await classStudentIds(organizationId, batch._id, session)
  return { batch, studentIds }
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

router.get('/batches/:batchId/study-feedback', async (req, res) => {
  const batchId = parse(objectId, req.params.batchId)
  const organizationId = req.organizationId
  const { batch, studentIds } = await classFeedbackRoster(organizationId, batchId)
  const students = await Student.find({ organizationId, _id: { $in: studentIds }, status: { $ne: 'DELETED' } })
    .select('name studyFeedback').sort({ name: 1, _id: 1 }).lean()
  res.json(new ApiResponse('Class feedback retrieved', { className: batch.name, students }))
})

router.patch('/batches/:batchId/study-feedback', async (req, res) => {
  const batchId = parse(objectId, req.params.batchId)
  const { entries } = parse(classFeedbackSchema, req.body)
  const result = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const { studentIds } = await classFeedbackRoster(organizationId, batchId, session)
    const eligible = new Set(studentIds.map(String))
    if (entries.some(({ studentId }) => !eligible.has(studentId))) {
      throw new ApiError(409, 'The class roster changed. Reopen the class before submitting feedback.')
    }
    return saveStudyFeedback(organizationId, entries, session)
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

router.delete('/students/:studentId', (req, res) => updateStudentStatus(req, res, 'DELETED'))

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
