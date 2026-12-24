import assert from 'node:assert/strict'
import test from 'node:test'
import { scheduledOccurrences } from '../src/utils/classSchedule.js'
import { availableLessonSessions } from '../src/utils/lessonSchedule.js'
import { summarizeUpcomingClasses } from '../src/utils/upcomingClasses.js'

const batch = {
  _id: 'class', name: 'English', status: 'ACTIVE', type: 'REGULAR',
  schedule: [
    { weekday: 'THURSDAY', startTime: '16:00', endTime: '17:00' },
    { weekday: 'FRIDAY', startTime: '17:00', endTime: '18:00' },
  ],
}
const now = new Date('2026-12-24T13:00:00+05:30')

test('changing one session preserves the next weekly occurrence and exposes the replacement in lesson planning', () => {
  const changes = [
    { batchId: batch._id, date: '2026-12-24', startTime: '16:00',
      replacement: { date: '2026-12-26', startTime: '11:00', endTime: '12:00' } },
    { batchId: batch._id, date: '2026-12-25', startTime: '17:00' },
  ]
  const roster = summarizeUpcomingClasses([batch], now, Infinity, changes, 28)
  assert.deepEqual(roster.upcomingClasses.slice(0, 3).map(({ date, startTime, rescheduled }) => [date, startTime, !!rescheduled]), [
    ['2026-12-26', '11:00', true],
    ['2026-12-31', '16:00', false],
    ['2027-01-01', '17:00', false],
  ])
  assert.deepEqual(scheduledOccurrences(batch, '2026-12-24', changes), [])
  assert.deepEqual(scheduledOccurrences(batch, '2026-12-25', changes), [])
  assert.deepEqual(availableLessonSessions(batch, [], now, changes)[0],
    { date: '2026-12-26', startTime: '11:00', endTime: '12:00' })
  assert.equal(availableLessonSessions(batch, [changes[0].replacement], now, changes)[0].date, '2026-12-31')
})
