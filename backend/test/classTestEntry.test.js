import test from 'node:test'
import assert from 'node:assert/strict'
import { checkTestEntry, testEnd, testEntryEnd } from '../src/utils/classTest.js'

const startsAt = new Date('2026-12-25T19:00:00+05:30')

test('entry closes at 30 minutes while existing attempts keep the original deadline', () => {
  const exam = { startsAt, durationMinutes: 60 }
  const cutoff = Date.parse('2026-12-25T19:30:00+05:30')
  assert.equal(testEntryEnd(exam), cutoff)
  assert.doesNotThrow(() => checkTestEntry(exam, cutoff - 1, null, 'first'))
  assert.throws(() => checkTestEntry(exam, cutoff, null, 'first'), /expired/)
  const entry = { attemptKey: 'first' }
  assert.doesNotThrow(() => checkTestEntry(exam, cutoff, entry, 'first'))
  assert.throws(() => checkTestEntry(exam, cutoff - 1, entry, 'second'), /already started/)
  assert.equal(testEnd(exam), Date.parse('2026-12-25T20:00:00+05:30'))
  assert.throws(() => checkTestEntry(exam, testEnd(exam), entry, 'first'), /ended/)
})

test('short tests also allow only the original attempt until the scheduled end', () => {
  for (const durationMinutes of [15, 30]) {
    const exam = { startsAt, durationMinutes }
    assert.equal(testEntryEnd(exam), testEnd(exam))
    assert.throws(() => checkTestEntry(exam, startsAt.getTime() - 1), /not opened/)
    assert.throws(() => checkTestEntry(exam, startsAt.getTime(), { attemptKey: 'first' }, 'second'), /already started/)
    assert.throws(() => checkTestEntry(exam, testEnd(exam)), /ended/)
  }
})
