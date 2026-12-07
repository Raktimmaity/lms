import { weekdays } from '../models/Batch.js'

const dayMinutes = 24 * 60
const weekMinutes = 7 * dayMinutes
const localClock = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function summarizeUpcomingClasses(batches, now = new Date()) {
  const parts = Object.fromEntries(localClock.formatToParts(now).map(({ type, value }) => [type, value]))
  const minuteOfWeek = weekdays.indexOf(parts.weekday.toUpperCase()) * dayMinutes + Number(parts.hour) * 60 + Number(parts.minute)
  const schedule = batches.flatMap(({ _id, name, type, className, schedule }) =>
    schedule.map(({ weekday, startTime, endTime }) => {
      const [hour, minute] = startTime.split(':').map(Number)
      const starts = weekdays.indexOf(weekday) * dayMinutes + hour * 60 + minute
      return { batchId: _id, name, type, className, weekday, startTime, endTime, delay: (starts - minuteOfWeek + weekMinutes) % weekMinutes }
    }),
  ).sort((a, b) => a.delay - b.delay)

  return {
    upcomingCount: schedule.length,
    upcomingClasses: schedule.slice(0, 3),
    upcomingSpecial: schedule.find(({ type }) => type === 'GRAMMAR_SPECIAL') ?? null,
  }
}
