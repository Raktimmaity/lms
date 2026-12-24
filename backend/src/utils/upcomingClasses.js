import { lessonClock } from './lessonSchedule.js'
import { addScheduleDays, dayMinutes, scheduledOccurrences, timeMinutes } from './classSchedule.js'

export function summarizeUpcomingClasses(batches, now = new Date(), limit = 3, changes = [], days = 7) {
  const { date: today, time } = lessonClock(now)
  const schedule = []
  for (let day = 0; day <= days; day++) {
    const date = addScheduleDays(today, day)
    for (const batch of batches) {
      const { _id: batchId, name, type, className, classTypeName } = batch
      for (const slot of scheduledOccurrences(batch, date, changes)) {
        const delay = day * dayMinutes + timeMinutes(slot.startTime) - timeMinutes(time)
        if (delay < 0 || (days === 7 && delay >= 7 * dayMinutes)) continue
        schedule.push({ batchId, name, type, className, classTypeName, ...slot, delay })
      }
    }
  }
  schedule.sort((a, b) => a.delay - b.delay)
  return {
    today,
    upcomingCount: schedule.filter(({ delay }) => delay < 7 * dayMinutes).length,
    upcomingClasses: schedule.slice(0, limit),
    upcomingSpecial: schedule.find(({ type }) => type === 'GRAMMAR_SPECIAL') ?? null,
  }
}
