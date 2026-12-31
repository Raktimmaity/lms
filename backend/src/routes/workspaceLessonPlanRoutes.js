import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import LessonPlan, { lessonContentDetails, publicLessonPlan } from '../models/LessonPlan.js'
import LessonPracticeAttempt from '../models/LessonPracticeAttempt.js'
import Student from '../models/Student.js'
import { classStudentIds } from '../utils/batchAccess.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { discardHomeworkFile, parseLessonMaterial, sendHomeworkFile, storeHomeworkFile } from '../utils/homeworkStorage.js'
import { availableLessonSessions, isUpcomingSession, lessonClock, lessonPlanningDays, planDetails, scheduledSlot } from '../utils/lessonSchedule.js'
import { addScheduleDays, classChanges } from '../utils/classSchedule.js'
import { effectiveBatchStatus } from '../utils/batchAccess.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { practiceQuestion } from '../utils/practice.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
import { name, objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const maxMaterials = 10
const materialStorage = { lesson: true }
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
const multipart = multer({
  defParamCharset: 'utf8',
  limits: { files: maxMaterials, fileSize: 8 * 1024 * 1024, fields: 1, fieldSize: 256 * 1024, parts: maxMaterials + 2, fieldNestingDepth: 0 },
}).array('materials', maxMaterials)

function youtubeVideoId(link) {
  const url = URL.parse(link)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return
  const path = url.pathname.split('/')
  if (url.hostname === 'youtu.be' && path.length === 2) return path[1]
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
    if (url.pathname === '/watch') return url.searchParams.get('v')
    if (path.length === 3 && ['embed', 'shorts', 'live'].includes(path[1])) return path[2]
  }
  if (['youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(url.hostname) &&
    path.length === 3 && path[1] === 'embed') return path[2]
}

const schema = z.strictObject({
  date: z.iso.date(),
  lessonPlanId: objectId.optional(),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Choose a valid class time.'),
  title: name,
  chapter: z.string().trim().min(1, 'Enter the chapter.').max(120),
  topic: z.string().trim().min(1, 'Enter the topic.').max(120),
  discussion: z.string().trim().min(1, 'Enter what you will discuss.').max(4000),
  videos: z.array(z.strictObject({
    title: name,
    url: z.string().trim().max(2048).transform((link) => youtubeVideoId(link) ?? '')
      .pipe(z.string().regex(/^[\w-]{11}$/, 'Enter a valid HTTPS YouTube video link.')),
  }).transform(({ title, url }) => ({ title, videoId: url }))).max(10).optional(),
  questions: z.array(practiceQuestion).max(20).optional(),
  removeMaterialIds: z.array(objectId).max(maxMaterials).default([]),
})

function readMaterials(req, res, next) {
  if (!req.is('multipart/form-data')) return next()
  multipart(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, 'Each study material must be 8 MB or smaller.'))
    if (error) return next(new ApiError(400, 'Upload up to 10 files using the lesson plan form.'))
    try {
      req.body = JSON.parse(req.body.plan)
    } catch {
      return next(new ApiError(400, 'Invalid lesson plan details.'))
    }
    next()
  })
}

router.get('/lesson-plans', async (req, res) => {
  const page = parse(pageQuery, req.query)
  const organizationId = req.organizationId
  const batches = await Batch.find({ organizationId }).select('name status schedule batchType').lean()
  const byId = new Map(batches.map((batch) => [String(batch._id), batch]))
  const results = await paginate(LessonPlan, { organizationId, batchId: { $in: batches.map(({ _id }) => _id) } },
    page, `${planDetails} ${lessonContentDetails}`, { date: 1, startTime: 1, _id: 1 })
  res.json(new ApiResponse('Lesson plans retrieved', {
    ...results,
    items: results.items.map((plan) => {
      const batch = byId.get(String(plan.batchId))
      return { ...publicLessonPlan(plan), batch, allDay: batch.batchType === 'private' }
    }),
  }))
})

router.get('/batches/:batchId/lesson-plans', async (req, res) => {
  const filter = { organizationId: req.organizationId, batchId: parse(objectId, req.params.batchId) }
  const [batch, records] = await Promise.all([
    Batch.findOne({ _id: filter.batchId, organizationId: filter.organizationId })
      .select('status schedule batchType privateRoom.enrollmentStatus').lean(),
    LessonPlan.find(filter).select(`${planDetails} ${lessonContentDetails}`).sort({ date: -1, startTime: -1 }).lean(),
  ])
  if (!batch) throw new ApiError(404, 'Class not found.')
  const plans = records.map((plan) => ({ ...publicLessonPlan(plan), allDay: batch.batchType === 'private' }))
  let data = plans
  if (req.query.includeSlots === 'true') {
    const now = new Date()
    const { date } = lessonClock(now)
    const changes = await classChanges(filter.organizationId, [filter.batchId], date, addScheduleDays(date, lessonPlanningDays))
    data = { plans, availableSessions: availableLessonSessions(batch, plans, now, changes) }
  }
  res.json(new ApiResponse('Lesson plans retrieved', data))
})

async function saveLessonPlan(req, res) {
  const batchId = parse(objectId, req.params.batchId)
  const { date, startTime, lessonPlanId, removeMaterialIds, ...details } = parse(schema, req.body)
  const selected = new Set(removeMaterialIds.map((id) => id.toLowerCase()))
  const files = (req.files ?? []).map(parseLessonMaterial)
  const uploads = await Promise.allSettled(files.map((file) => storeHomeworkFile(file, materialStorage)))
  const uploaded = uploads.filter(({ status }) => status === 'fulfilled').map(({ value }) => value)
  const failure = uploads.find(({ status }) => status === 'rejected')

  async function save(session) {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const batch = await Batch.findOne({ _id: batchId, organizationId, status: 'ACTIVE' }).session(session)
    if (!batch || effectiveBatchStatus(batch) !== 'ACTIVE') throw new ApiError(404, 'Select an active class in this organization.')

    const changes = await classChanges(organizationId, [batchId], date, date, session)
    const slot = scheduledSlot(batch, date, startTime, changes)
    if (!slot) throw new ApiError(400, 'Choose a date and time that match the class schedule.')
    const key = { organizationId, batchId, date, startTime }
    const existing = await LessonPlan.findOne(key).session(session)
    if (req.method === 'POST') {
      if (slot.allDay ? date < lessonClock().date : !isUpcomingSession(date, startTime)) {
        throw new ApiError(400, 'Choose today or a future date with an available session.')
      }
      if (existing) throw new ApiError(409, 'A lesson plan already exists for this session. Open it to edit.')
      const [created] = await LessonPlan.create([{
        ...key, ...details, materials: uploaded, endTime: slot.endTime, createdBy: req.user._id,
      }], { session })
      await recordStudentNotification({
        organizationId, batchId, title: 'New lesson plan', detail: created.title, view: 'classes',
      }, session)
      return { plan: created, removed: [] }
    }
    if (!existing || lessonPlanId && !existing._id.equals(lessonPlanId)) {
      throw new ApiError(404, 'Lesson plan not found for this session.')
    }
    const retained = existing.materials.filter(({ _id }) => !selected.has(String(_id)))
    if (retained.length + uploaded.length > maxMaterials) {
      throw new ApiError(400, 'Keep up to 10 study materials per lesson plan.')
    }
    const removed = existing.materials.filter(({ _id }) => selected.has(String(_id)))
    const addsVideos = details.videos?.some(({ videoId }) => !existing.videos.some((video) => video.videoId === videoId))
    existing.set({ ...details, materials: [...retained, ...uploaded], endTime: slot.endTime })
    await existing.save({ session })
    if (uploaded.length || addsVideos) await recordStudentNotification({
      organizationId, batchId, title: 'Lesson material added', detail: existing.title, view: 'classes',
    }, session)
    return { plan: existing, removed }
  }

  let result
  try {
    if (failure) throw failure.reason
    result = await transaction(save)
  } catch (error) {
    await Promise.all(uploaded.map((file) => discardHomeworkFile(file, materialStorage)))
    throw error
  }
  await Promise.all(result.removed.map((file) => discardHomeworkFile(file, materialStorage)))
  res.status(req.method === 'POST' ? 201 : 200).json(new ApiResponse('Lesson plan saved', publicLessonPlan(result.plan)))
}

router.post('/batches/:batchId/lesson-plans', readMaterials, saveLessonPlan)
router.put('/batches/:batchId/lesson-plans', readMaterials, saveLessonPlan)

function lessonKey(req) {
  return {
    _id: parse(objectId, req.params.id),
    batchId: parse(objectId, req.params.batchId),
    organizationId: req.organizationId,
  }
}

router.patch('/batches/:batchId/lesson-plans/:id/complete', async (req, res) => {
  const key = lessonKey(req)
  const { completed } = parse(z.strictObject({ completed: z.boolean().default(true) }), req.body ?? {})
  const plan = await transaction(async (session) => {
    await lockWorkspace(key.organizationId, req.user._id, session)
    const existing = await LessonPlan.findOne(key).session(session)
    if (!existing) throw new ApiError(404, 'Lesson plan not found.')
    if (completed && !existing.completedAt) {
      const changes = await classChanges(key.organizationId, [key.batchId], existing.date, existing.date, session)
      const cancelled = changes.some(({ cancelledSlot }) =>
        cancelledSlot?.date === existing.date && cancelledSlot.startTime === existing.startTime)
      if (cancelled) throw new ApiError(409, 'A cancelled class cannot be marked complete.')
    }
    if (Boolean(existing.completedAt) !== completed) {
      existing.completedAt = completed ? new Date() : null
      await existing.save({ session })
      if (completed) await recordStudentNotification({
        organizationId: existing.organizationId, batchId: existing.batchId,
        title: 'Lesson marked complete', detail: existing.title, view: 'syllabus',
      }, session)
    }
    return existing
  })
  res.json(new ApiResponse(completed ? 'Lesson plan completed' : 'Lesson plan marked incomplete', publicLessonPlan(plan)))
})

router.delete('/batches/:batchId/lesson-plans/:id', async (req, res) => {
  const key = lessonKey(req)
  const plan = await transaction(async (session) => {
    await lockWorkspace(key.organizationId, req.user._id, session)
    const removed = await LessonPlan.findOneAndDelete(key).session(session)
    if (!removed) throw new ApiError(404, 'Lesson plan not found.')
    return removed
  })
  await Promise.all(plan.materials.map((file) => discardHomeworkFile(file, materialStorage)))
  res.json(new ApiResponse('Lesson plan deleted'))
})

router.get('/batches/:batchId/lesson-plans/:id/materials/:fileId', async (req, res) => {
  const plan = await LessonPlan.findOne(lessonKey(req)).select('materials')
  const file = plan?.materials.id(parse(objectId, req.params.fileId))
  if (!file) throw new ApiError(404, 'Study material not found.')
  await sendHomeworkFile(res, file, { ...materialStorage, previewText: req.query.preview === 'text' })
})

router.get('/batches/:batchId/lesson-plans/:id/practice-scores', async (req, res) => {
  const key = lessonKey(req)
  const plan = await LessonPlan.findOne(key).select('title chapter topic date startTime endTime questions.points').lean()
  if (!plan) throw new ApiError(404, 'Lesson plan not found.')
  const [attempts, enrolled] = await Promise.all([
    LessonPracticeAttempt.find({ organizationId: key.organizationId, lessonPlanId: plan._id })
      .select('studentId attempt score total createdAt').sort({ attempt: 1 }).lean(),
    classStudentIds(key.organizationId, key.batchId),
  ])
  const byStudent = new Map()
  for (const item of attempts) {
    const id = String(item.studentId)
    if (!byStudent.has(id)) byStudent.set(id, [])
    byStudent.get(id).push({ attempt: item.attempt, score: item.score, total: item.total, submittedAt: item.createdAt })
  }
  const ids = [...new Set([...enrolled.map(String), ...byStudent.keys()])]
  const students = await Student.find({ organizationId: key.organizationId, _id: { $in: ids } }).select('name').lean()
  const rows = students.map(({ _id, name: studentName }) => {
    const tries = byStudent.get(String(_id)) ?? []
    const percent = ({ score, total }) => total ? score / total : 0
    const best = tries.reduce((top, item) => (!top || percent(item) > percent(top) ? item : top), null)
    return { studentId: _id, name: studentName, attempts: tries, best, latest: tries.at(-1) ?? null }
  }).sort((a, b) => Number(!a.attempts.length) - Number(!b.attempts.length) || a.name.localeCompare(b.name))
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice scores retrieved', {
    lessonPlan: {
      _id: plan._id, title: plan.title, chapter: plan.chapter, topic: plan.topic, date: plan.date,
      startTime: plan.startTime, endTime: plan.endTime, questionCount: plan.questions?.length ?? 0,
      totalMarks: (plan.questions ?? []).reduce((sum, { points }) => sum + (points ?? 1), 0),
    },
    students: rows,
  }))
})

export default router
