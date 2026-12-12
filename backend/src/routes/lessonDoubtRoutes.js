import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import LessonDoubt from '../models/LessonDoubt.js'
import LessonPlan from '../models/LessonPlan.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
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
  const plan = await LessonPlan.findOne({ _id: lessonPlanId, organizationId, batchId: { $in: classes.map(({ _id }) => _id) } })
    .select('batchId title topic date createdBy').lean()
  if (!plan) throw new ApiError(404, 'Choose a lesson plan from one of your classes.')

  const batch = await Batch.findOne({ _id: plan.batchId, organizationId, status: 'ACTIVE' }).select('name teacherId').lean()
  if (!batch) throw new ApiError(404, 'This class is no longer available.')
  const doubt = await LessonDoubt.create({
    organizationId, studentId: student._id, teacherId: batch.teacherId ?? plan.createdBy, lessonPlanId: plan._id,
    studentName: student.name, className: batch.name, lessonTitle: plan.title, topic: plan.topic, lessonDate: plan.date, question,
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
  const page = parse(pageQuery, req.query)
  const doubts = await paginate(LessonDoubt, { organizationId: req.organizationId, teacherId: req.user._id }, page, cardFields)
  res.json(new ApiResponse('Student doubts retrieved', doubts))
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
    await recordStudentNotification({
      organizationId, studentId: doubt.studentId, title: 'Teacher replied to your doubt',
      detail: doubt.topic, view: 'ask-doubt',
    }, session)
  })
  res.json(new ApiResponse('Reply sent', { _id }))
})
