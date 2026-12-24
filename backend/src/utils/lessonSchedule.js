import LessonPlan from '../models/LessonPlan.js'
import { effectiveBatchStatus } from './batchAccess.js'
import { scheduledOccurrences } from './classSchedule.js'

// Private rooms use one date key per day in the existing session index.
const privateDay = { startTime: '00:00', endTime: '23:59', allDay: true }

export const planDetails = 'batchId date startTime endTime title chapter topic discussion completedAt'
const classClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function lessonClock(now = new Date()) {
  const parts = Object.fromEntries(classClock.formatToParts(now).map(({ type, value }) => [type, value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

export function isUpcomingSession(date, startTime, clock = lessonClock()) {
  return date > clock.date || (date === clock.date && startTime > clock.time)
}

export const lessonPlanningDays = 84

export function availableLessonSessions(batch, plans, now = new Date(), changes = []) {
  if (effectiveBatchStatus(batch) !== 'ACTIVE') return []
  const clock = lessonClock(now)
  const start = new Date(`${clock.date}T00:00:00Z`).getTime()
  const booked = new Set(plans.map((plan) => `${plan.date}/${plan.startTime}`))
  const sessions = []
  for (let day = 0; day < lessonPlanningDays; day++) {
    const dayDate = new Date(start + day * 86400000)
    const date = dayDate.toISOString().slice(0, 10)
    if (batch.batchType === 'private') {
      if (!booked.has(`${date}/${privateDay.startTime}`)) sessions.push({ date, ...privateDay })
      continue
    }
    const slots = scheduledOccurrences(batch, date, changes).sort((a, b) => a.startTime.localeCompare(b.startTime))
    for (const { startTime, endTime } of slots) {
      if (isUpcomingSession(date, startTime, clock) && !booked.has(`${date}/${startTime}`)) {
        sessions.push({ date, startTime, endTime })
      }
    }
  }
  return sessions
}

export function scheduledSlot(batch, date, startTime, changes = []) {
  if (batch.batchType === 'private') return startTime === privateDay.startTime ? privateDay : undefined
  return scheduledOccurrences(batch, date, changes).find((slot) => slot.startTime === startTime)
}

function slotKey({ batchId, date, startTime }) {
  return `${batchId}/${date}/${startTime}`
}

export async function attachUpcomingPlans(organizationId, upcoming) {
  const slots = [...upcoming.upcomingClasses, upcoming.upcomingSpecial].filter(Boolean)
  const keys = new Map(slots.map((slot) => [slotKey(slot), {
    batchId: slot.batchId, date: slot.date, startTime: slot.startTime,
  }]))
  if (!keys.size) return upcoming

  const plans = await LessonPlan.find({ organizationId, $or: [...keys.values()] }).select(planDetails).lean()
  const bySlot = new Map(plans.map((plan) => [slotKey(plan), plan]))
  slots.forEach((slot) => {
    const plan = bySlot.get(slotKey(slot))
    if (plan) slot.lessonPlan = plan
  })
  return upcoming
}
