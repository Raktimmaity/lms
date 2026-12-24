import { weekdays } from '../models/Batch.js'
import ClassScheduleChange from '../models/ClassScheduleChange.js'
export const dayMinutes = 24 * 60
export const scheduleWindow = 28
export const timeMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const addScheduleDays = (date, days) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * dayMinutes * 60_000).toISOString().slice(0, 10)

export function classChanges(organizationId, batchIds, from, through, session = null) {
  const period = { $gte: from, $lte: through }
  return ClassScheduleChange.find({
    organizationId, batchId: { $in: batchIds }, $or: [
      { date: period }, { 'replacement.date': period }, { 'cancelledSlot.date': period },
    ],
  }).session(session).lean()
}

export function scheduledOccurrences(batch, date, changes = []) {
  const weekday = weekdays[(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7]
  const forBatch = changes.filter(({ batchId }) => String(batchId) === String(batch._id))
  const replaced = new Set(forBatch.filter((change) => change.date === date).map(({ startTime }) => startTime))
  const recurring = batch.schedule.filter((slot) => slot.weekday === weekday && !replaced.has(slot.startTime))
    .map(({ startTime, endTime }) => ({ date, weekday, startTime, endTime }))
  const replacements = forBatch.filter(({ replacement }) => replacement?.date === date)
    .map(({ replacement }) => ({ ...replacement, weekday, rescheduled: true }))
  return [...recurring, ...replacements]
}
