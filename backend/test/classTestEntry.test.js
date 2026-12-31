import test from 'node:test'
import assert from 'node:assert/strict'
import { attemptEnd, checkTestEntry } from '../src/utils/classTest.js'

const startsAt = new Date('2026-12-25T19:00:00+05:30')

test('a class test never stops accepting a first attempt once it opens', () => {
  const exam = { startsAt, durationMinutes: 60 }
  assert.throws(() => checkTestEntry(exam, startsAt.getTime() - 1, null, 'first'), /not opened/)
  assert.doesNotThrow(() => checkTestEntry(exam, startsAt.getTime(), null, 'first'))
  assert.doesNotThrow(() => checkTestEntry(exam, startsAt.getTime() + 30 * 86_400_000, null, 'first'))
})

test('each student is timed from their own start and keeps one attempt', () => {
  const exam = { startsAt, durationMinutes: 30 }
  const startedAt = new Date(startsAt.getTime() + 2 * 86_400_000)
  const entry = { attemptKey: 'first', startedAt }
  assert.equal(attemptEnd(exam, entry), startedAt.getTime() + 30 * 60_000)
  assert.doesNotThrow(() => checkTestEntry(exam, attemptEnd(exam, entry) - 1, entry, 'first'))
  assert.throws(() => checkTestEntry(exam, startedAt.getTime(), entry, 'second'), /already started/)
  assert.throws(() => checkTestEntry(exam, attemptEnd(exam, entry), entry, 'first'), /ended/)
})
