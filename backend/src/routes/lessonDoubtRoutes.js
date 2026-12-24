import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import LessonDoubt from '../models/LessonDoubt.js'
import LessonPlan from '../models/LessonPlan.js'
import Student from '../models/Student.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockOrganization, lockWorkspace, transaction } from '../utils/management.js'
import { recordStudentNotification, recordTeacherNotification } from '../utils/studentNotifications.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { objectId, paginate, paging, parse } from '../utils/validation.js'

export const studentDoubtRoutes = Router()
export const teacherDoubtRoutes = Router()

const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const lessonQuery = z.strictObject({ batchId: objectId.optional() })
const message = z.string().trim().min(1, 'Enter a message.').max(2000)
const questionBody = z.strictObject({ lessonPlanId: objectId, question: message })
const editBody = questionBody.pick({ question: true })
const replyBody = z.strictObject({ reply: message })
const cardFields = 'studentName className lessonTitle topic lessonDate question reply repliedAt createdAt'

studentDoubtRoutes.use('/doubts', async (req, _res, next) => {
  req.studentContext = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  next()
})

studentDoubtRoutes.get('/doubts/lessons', async (req, res) => {
  const { batchId } = parse(lessonQuery, req.query)
  const { organizationId, classes } = req.studentContext
  if (batchId && !classes.some(({ _id }) => String(_id) === batchId.toLowerCase())) {
    throw new ApiError(404, 'Choose one of your classes.')
  }
  const lessons = await LessonPlan.find({ organizationId, batchId: batchId ?? { $in: classes.map(({ _id }) => _id) } })
    .select('batchId title topic date startTime')
    .sort({ date: -1, startTime: -1 }).lean()
  res.json(new ApiResponse('Lesson options retrieved', lessons))
})

studentDoubtRoutes.get('/doubts', async (req, res) => {
  const { organizationId, student } = req.studentContext
  const page = parse(pageQuery, req.query)
  const doubts = await paginate(LessonDoubt, { organizationId, studentId: student._id }, page, cardFields)
  res.json(new ApiResponse('Doubts retrieved', doubts))
})

studentDoubtRoutes.post('/doubts', async (req, res) => {
  const { organizationId, student, classes } = req.studentContext
  const { lessonPlanId, question } = parse(questionBody, req.body)
  const doubt = await transaction(async (session) => {
    await lockOrganization(organizationId, session)
    if (!(await Student.exists({ _id: student._id, organizationId, status: 'ACTIVE' }).session(session))) {
      throw new ApiError(403, 'This student account is no longer active.')
    }
    const plan = await LessonPlan.findOne({ _id: lessonPlanId, organizationId, batchId: { $in: classes.map(({ _id }) => _id) } })
      .select('batchId title topic date createdBy').session(session).lean()
    if (!plan) throw new ApiError(404, 'Choose a lesson plan from one of your classes.')

    const batch = await Batch.findOne({ _id: plan.batchId, organizationId, status: 'ACTIVE' })
      .select('name teacherId').session(session).lean()
    if (!batch) throw new ApiError(404, 'This class is no longer available.')
    const [created] = await LessonDoubt.create([{
      organizationId, studentId: student._id, teacherId: batch.teacherId ?? plan.createdBy, lessonPlanId: plan._id,
      studentName: student.name, className: batch.name, lessonTitle: plan.title, topic: plan.topic, lessonDate: plan.date, question,
    }], { session })
    await recordTeacherNotification({
      organizationId, teacherId: created.teacherId, title: 'New student doubt',
      detail: `${student.name} · ${plan.title}`, view: 'student-doubts',
    }, session)
    return created
  })
  res.status(201).json(new ApiResponse('Doubt sent', { _id: doubt._id }))
})

function ownedDoubt(req) {
  const { organizationId, student } = req.studentContext
  return { _id: parse(objectId, req.params.id), organizationId, studentId: student._id }
}

studentDoubtRoutes.patch('/doubts/:id', async (req, res) => {
  const { question } = parse(editBody, req.body)
  const filter = ownedDoubt(req)
  const result = await LessonDoubt.updateOne({ ...filter, repliedAt: null }, { $set: { question } }, { runValidators: true })
  if (!result.matchedCount) {
    if (await LessonDoubt.exists(filter)) throw new ApiError(409, 'Your teacher has already replied to this doubt.')
    throw new ApiError(404, 'Doubt not found.')
  }
  res.json(new ApiResponse('Doubt updated'))
})

studentDoubtRoutes.delete('/doubts/:id', async (req, res) => {
  const result = await LessonDoubt.deleteOne(ownedDoubt(req))
  if (!result.deletedCount) throw new ApiError(404, 'Doubt not found.')
  res.json(new ApiResponse('Doubt deleted'))
})

teacherDoubtRoutes.get('/doubts', async (req, res) => {
  const { page, limit, className } = parse(pageQuery.extend({ className: z.string().trim().min(1).max(120).optional() }), req.query)
  const organizationId = req.organizationId
  const byClass = className ? [{ $match: { classLabel: className } }] : []
  const [result] = await LessonDoubt.aggregate([
    { $match: { organizationId, teacherId: req.user._id } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $lookup: {
      from: Student.collection.name, localField: 'studentId', foreignField: '_id', as: 'student',
      pipeline: [{ $match: { organizationId, status: { $ne: 'DELETED' } } }, { $project: { _id: 1 } }],
    } },
    { $match: { 'student.0': { $exists: true } } },
    { $lookup: {
      from: LessonPlan.collection.name, localField: 'lessonPlanId', foreignField: '_id', as: 'lesson',
      pipeline: [{ $match: { organizationId } }, { $project: { batchId: 1 } }],
    } },
    { $lookup: {
      from: Batch.collection.name, localField: 'lesson.batchId', foreignField: '_id', as: 'room',
      pipeline: [{ $match: { organizationId } }, { $project: { className: 1 } }],
    } },
    { $set: {
      classLabel: { $let: {
        vars: { grade: { $ifNull: [{ $arrayElemAt: ['$room.className', 0] }, ''] } },
        in: { $cond: [{ $ne: ['$$grade', ''] }, '$$grade', '$className'] },
      } },
    } },
    { $facet: {
      items: [
        ...byClass, { $skip: (page - 1) * limit }, { $limit: limit },
        { $project: Object.fromEntries([...cardFields.split(' '), 'classLabel'].map((field) => [field, 1])) },
      ],
      total: [...byClass, { $count: 'value' }],
      classes: [{ $group: { _id: '$classLabel' } }, { $sort: { _id: 1 } }],
    } },
  ])
  res.json(new ApiResponse('Student doubts retrieved', {
    items: result.items, total: result.total[0]?.value ?? 0, page, limit,
    classes: result.classes.map(({ _id }) => _id),
  }))
})

teacherDoubtRoutes.patch('/doubts/:id/reply', async (req, res) => {
  const _id = parse(objectId, req.params.id)
  const { reply } = parse(replyBody, req.body)
  await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const filter = { _id, organizationId, teacherId: req.user._id }
    const doubt = await LessonDoubt.findOneAndUpdate({ ...filter, repliedAt: null }, { reply, repliedAt: new Date() }, {
      session, returnDocument: 'after', runValidators: true,
    }).select('studentId topic').lean()
    if (!doubt) {
      if (await LessonDoubt.exists(filter).session(session)) throw new ApiError(409, 'A reply has already been sent for this doubt.')
      throw new ApiError(404, 'Doubt not found.')
    }
    if (!(await Student.exists({ _id: doubt.studentId, organizationId, status: { $ne: 'DELETED' } }).session(session))) {
      throw new ApiError(404, 'Doubt not found.')
    }
    await recordStudentNotification({
      organizationId, studentId: doubt.studentId, title: 'Teacher replied to your doubt',
      detail: doubt.topic, view: 'ask-doubt',
    }, session)
  })
  res.json(new ApiResponse('Reply sent', { _id }))
})
