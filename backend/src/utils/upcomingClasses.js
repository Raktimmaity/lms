import { weekdays } from '../models/Batch.js'

const dayMinutes = 24 * 60
const weekMinutes = 7 * dayMinutes
const localClock = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export function summarizeUpcomingClasses(batches, now = new Date(), limit = 3) {
  const parts = Object.fromEntries(localClock.formatToParts(now).map(({ type, value }) => [type, value]))
  const minuteOfDay = Number(parts.hour) * 60 + Number(parts.minute)
  const minuteOfWeek = weekdays.indexOf(parts.weekday.toUpperCase()) * dayMinutes + minuteOfDay
  const today = `${parts.year}-${parts.month}-${parts.day}`
  const midnight = new Date(`${today}T00:00:00Z`).getTime()
  const schedule = batches.flatMap(({ _id, name, type, className, classTypeName, schedule }) =>
    schedule.map(({ weekday, startTime, endTime }) => {
      const [hour, minute] = startTime.split(':').map(Number)
      const starts = weekdays.indexOf(weekday) * dayMinutes + hour * 60 + minute
      const delay = (starts - minuteOfWeek + weekMinutes) % weekMinutes
      const date = new Date(midnight + Math.floor((minuteOfDay + delay) / dayMinutes) * 86400000).toISOString().slice(0, 10)
      return { batchId: _id, name, type, className, classTypeName, weekday, date, startTime, endTime, delay }
    }),
  ).sort((a, b) => a.delay - b.delay)

  return {
    today,
    upcomingCount: schedule.length,
    upcomingClasses: schedule.slice(0, limit),
    upcomingSpecial: schedule.find(({ type }) => type === 'GRAMMAR_SPECIAL') ?? null,
  }
}
