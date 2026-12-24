import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import ClassScheduleChange from '../models/ClassScheduleChange.js'
import LessonPlan from '../models/LessonPlan.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { addScheduleDays, classChanges, dayMinutes, scheduledOccurrences, scheduleWindow, timeMinutes } from '../utils/classSchedule.js'
import { batchCategory } from '../utils/batchAccess.js'
import { isUpcomingSession, lessonClock } from '../utils/lessonSchedule.js'
import { lockWorkspace, transaction } from '../utils/management.js'
import { recordStudentNotification } from '../utils/studentNotifications.js'
import { objectId, parse } from '../utils/validation.js'

const router = Router()
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const currentSlot = { date: z.iso.date(), startTime: time }
const changeBody = z.discriminatedUnion('action', [
  z.strictObject({ ...currentSlot, action: z.literal('cancel'), reason: z.string().trim().max(120).optional() }),
  z.strictObject({ ...currentSlot, action: z.literal('reschedule'), newDate: z.iso.date(), newStartTime: time }),
])
const intervalText = ({ date, startTime, endTime }) => `${date} at ${startTime}${endTime ? `–${endTime}` : ''} IST`
const clockText = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

router.post('/batches/:batchId/class-schedule', async (req, res) => {
  const batchId = parse(objectId, req.params.batchId)
  const change = parse(changeBody, req.body)
  const { date, startTime } = change
  const replacement = await transaction(async (session) => {
    const organizationId = await lockWorkspace(req.organizationId, req.user._id, session)
    const batch = await Batch.findOne({ _id: batchId, organizationId, status: 'ACTIVE' })
      .select('name batchType type schedule').session(session).lean()
    if (!batch || batchCategory(batch) === 'private') throw new ApiError(404, 'Scheduled class not found.')
    const clock = lessonClock()
    const lastDate = addScheduleDays(clock.date, scheduleWindow)
    if (!isUpcomingSession(date, startTime, clock) || date > lastDate) {
      throw new ApiError(409, 'Choose an upcoming class session.')
    }
    const moves = change.action === 'reschedule'
    if (moves && (!isUpcomingSession(change.newDate, change.newStartTime, clock) || change.newDate > lastDate)) {
      throw new ApiError(400, 'Choose a future date and time within the next four weeks.')
    }
    const scope = { organizationId, batchId }
    const changes = await classChanges(organizationId, [batchId], clock.date, lastDate, session)
    const current = scheduledOccurrences(batch, date, changes).find((slot) => slot.startTime === startTime)
    if (!current) throw new ApiError(409, 'This class session has changed. Refresh the timetable and try again.')
    const previous = changes.find(({ replacement }) => replacement?.date === date && replacement.startTime === startTime)
    const plan = await LessonPlan.findOne({ ...scope, date, startTime }).session(session)
    if (plan?.completedAt) throw new ApiError(409, 'This class has already been completed.')

    let next
    if (moves) {
      const { newDate, newStartTime } = change
      if (date === newDate && startTime === newStartTime) throw new ApiError(400, 'Choose a different date or time.')
      const end = timeMinutes(newStartTime) + timeMinutes(current.endTime) - timeMinutes(startTime)
      if (end >= dayMinutes) throw new ApiError(400, 'Choose a time that allows the class to end before midnight.')
      next = { date: newDate, startTime: newStartTime, endTime: clockText(end) }
      const overlaps = scheduledOccurrences(batch, newDate, changes).some((slot) =>
        !(slot.date === date && slot.startTime === startTime) && slot.startTime < next.endTime && next.startTime < slot.endTime)
      const occupied = await LessonPlan.exists({ ...scope, date: newDate, startTime: newStartTime }).session(session)
      if (overlaps || occupied) throw new ApiError(409, 'This class already has a session or lesson plan at the new time.')
      if (plan) {
        plan.set(next)
        await plan.save({ session })
      }
    }
    const origin = previous ? { date: previous.date, startTime: previous.startTime } : { date, startTime }
    await ClassScheduleChange.updateOne({ ...scope, ...origin },
      next ? { $set: { replacement: next }, $unset: { cancelledSlot: 1 } }
        : { $set: { cancelledSlot: { date, startTime, endTime: current.endTime } }, $unset: { replacement: 1 } },
      { session, upsert: true })
    await recordStudentNotification({
      ...scope,
      title: moves ? 'Class rescheduled' : 'Class cancelled',
      detail: moves ? `${batch.name} · ${intervalText(current)} → ${intervalText(next)}`
        : `${batch.name} · ${intervalText(current)}${change.reason ? ` · ${change.reason}` : ''}`,
      view: 'classes', scheduleChange: true,
      ...(next && { classSlot: `${batchId}-${next.date}-${next.startTime}` }),
    }, session)
    return next
  })
  res.json(new ApiResponse(replacement ? 'Class rescheduled' : 'Class cancelled', { replacement }))
})

export default router
