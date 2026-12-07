import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import LessonPlan from '../models/LessonPlan.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { availableLessonSessions, isUpcomingSession, planDetails, scheduledSlot } from '../utils/lessonSchedule.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { name, objectId, parse } from '../utils/validation.js'

const router = Router()
const schema = z.strictObject({
  date: z.iso.date(),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Choose a valid class time.'),
  title: name,
  chapter: z.string().trim().min(1, 'Enter the chapter.').max(120),
  topic: z.string().trim().min(1, 'Enter the topic.').max(120),
  discussion: z.string().trim().min(1, 'Enter what you will discuss.').max(4000),
})

router.get('/batches/:batchId/lesson-plans', async (req, res) => {
  const filter = { organizationId: req.organizationId, batchId: parse(objectId, req.params.batchId) }
  const batch = await Batch.findOne({ _id: filter.batchId, organizationId: filter.organizationId }).select('status schedule').lean()
  if (!batch) {
    throw new ApiError(404, 'Class not found.')
  }
  const plans = await LessonPlan.find(filter).select(planDetails).sort({ date: -1, startTime: -1 }).lean()
  const data = req.query.includeSlots === 'true'
    ? { plans, availableSessions: availableLessonSessions(batch, plans) }
    : plans
  res.json(new ApiResponse('Lesson plans retrieved', data))
})

async function saveLessonPlan(req, res) {
  const batchId = parse(objectId, req.params.batchId)
  const { date, startTime, ...details } = parse(schema, req.body)
  const plan = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const batch = await Batch.findOne({ _id: batchId, organizationId, status: 'ACTIVE' }).session(session)
    if (!batch) throw new ApiError(404, 'Select an active class in this organization.')

    const slot = scheduledSlot(batch, date, startTime)
    if (!slot) throw new ApiError(400, 'Choose a date and time that match the class schedule.')
    const key = { organizationId, batchId, date, startTime }
    const existing = await LessonPlan.findOne(key).session(session)
    if (req.method === 'POST') {
      if (!isUpcomingSession(date, startTime)) throw new ApiError(400, 'Choose an upcoming class session.')
      if (existing) throw new ApiError(409, 'A lesson plan already exists for this session. Open it to edit.')
      const [created] = await LessonPlan.create([{
        ...key, ...details, endTime: slot.endTime, createdBy: req.user._id,
      }], { session })
      return created
    }
    if (!existing) throw new ApiError(404, 'Lesson plan not found for this session.')
    existing.set({ ...details, endTime: slot.endTime })
    return existing.save({ session })
  })
  res.status(req.method === 'POST' ? 201 : 200).json(new ApiResponse('Lesson plan saved', plan))
}

router.post('/batches/:batchId/lesson-plans', saveLessonPlan)
router.put('/batches/:batchId/lesson-plans', saveLessonPlan)

export default router
