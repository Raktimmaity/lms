import assert from 'node:assert/strict'
import test from 'node:test'
import { availableLessonSessions, scheduledSlot } from '../src/utils/lessonSchedule.js'

const now = new Date('2026-12-19T20:00:00Z')
const room = { batchType: 'private', status: 'ACTIVE', privateRoom: { enrollmentStatus: 'OPEN' }, schedule: [] }

test('private rooms offer one lesson per IST date without a timetable', () => {
  const dates = availableLessonSessions(room, [], now)
  assert.equal(dates.length, 84)
  assert.equal(dates[0].date, '2026-12-20')
  assert.equal(dates[0].allDay, true)
  assert.equal(scheduledSlot(room, dates[0].date, dates[0].startTime).allDay, true)
  assert.equal(scheduledSlot(room, dates[0].date, '09:30'), undefined)
  assert.deepEqual(availableLessonSessions(room, [dates[0]], now), dates.slice(1))
})

test('paused rooms and rooms with closed enrollment offer no dates', () => {
  assert.deepEqual(availableLessonSessions({ ...room, status: 'INACTIVE' }, [], now), [])
  assert.deepEqual(availableLessonSessions({ ...room, privateRoom: { enrollmentStatus: 'CLOSED' } }, [], now), [])
})

test('other classes still require scheduled times', () => {
  for (const batchType of ['regular', 'special']) {
    const batch = { batchType, status: 'ACTIVE', schedule: [] }
    assert.deepEqual(availableLessonSessions(batch, [], now), [])
    assert.equal(scheduledSlot(batch, '2026-12-20', '00:00'), undefined)
  }
})
