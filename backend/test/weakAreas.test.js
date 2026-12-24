import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeAreas, weeklyScores } from '../src/utils/weakAreas.js'

const area = { title: 'English', chapter: 'Chapter 1', topic: 'Reading skills' }

test('combines percentages from all four sources and includes genuine zero scores', () => {
  const submissions = [
    { homeworkId: { ...area, type: 'file' }, gradePercent: 0 },
    { homeworkId: { ...area, type: 'practice' }, result: { score: 1, total: 2 } },
    { homeworkId: { ...area, type: 'class-test', topic: ' Reading  Skills ' }, result: { score: 90, total: 100 } },
  ]
  const progress = [
    { source: 'lesson', scores: [{ ...area, score: 3, total: 5 }] },
    { source: 'weekly', scores: [{ ...area, score: 1, total: 1 }] },
  ]
  const { items } = summarizeAreas(submissions, progress)
  assert.equal(items.length, 1)
  assert.equal(items[0].percent, 60)
  assert.equal(items[0].count, 5)
  assert.match(items[0].suggestion, /Reading skills/)
  assert.deepEqual(items[0].sources.map(s => s.percent), [25, 90, 60, 100])
})

test('separates weekly topics and sorts weakest first', () => {
  const questions = [area, { ...area, topic: 'Grammar' }, area].map(area => ({ area }))
  const scores = weeklyScores(questions, { review: [{ earned: 1 }, { earned: 0 }, { earned: 1 }] })
  const { items } = summarizeAreas([], [{ source: 'weekly', scores }])
  assert.deepEqual(items.map(item => [item.topic, item.percent]), [['Grammar', 0], ['Reading skills', 100]])
})

test('excludes deleted and ungraded work and preserves the title for untagged tests', () => {
  const { items, ungraded, threshold } = summarizeAreas([
    { homeworkId: null },
    { homeworkId: { type: 'file' }, gradePercent: null },
    { homeworkId: { type: 'class-test' }, result: { score: 0, total: 20, pendingGrading: 1 } },
    { homeworkId: { type: 'class-test', title: 'Tenses' }, result: { score: 7, total: 10 } },
  ], [])
  assert.equal(ungraded, 2)
  assert.equal(items.length, 1)
  assert.equal(items[0].title, 'Tenses')
  assert.equal(items[0].percent, threshold)
})
