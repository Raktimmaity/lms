import assert from 'node:assert/strict'
import test from 'node:test'
import { sundayDate, sundayPaper } from '../src/utils/sundayPractice.js'
import { gradeClassTest, testSubmission } from '../src/utils/classTest.js'
import { practiceQuestions } from '../src/utils/practice.js'

const now = Date.parse('2026-12-26T18:30:00Z')
const id = n => String(n).padStart(24, '0')
const fill = n => ({ _id: id(n), type: 'fill', prompt: 'Question ' + n, answer: 'yes' })
const options = {
  now, studentId: id(9), lessons: [{ questions: [fill(1), fill(2), fill(3)] }], assignments: [],
}

test('Sunday opens and closes at midnight in India', () => {
  assert.equal(sundayDate(now - 1), null)
  assert.equal(sundayDate(now), '2026-12-27')
  assert.equal(sundayDate(now + 86_399_999), '2026-12-27')
  assert.equal(sundayPaper({ ...options, now: now + 86_400_000 }), null)
  assert.notEqual(sundayPaper(options).revision, sundayPaper({ ...options, now: now + 7 * 86_400_000 }).revision)
})

test('requires three distinct questions and skips written, active and future test questions', () => {
  const lessons = [{ questions: [fill(1), fill(2), { ...fill(3), prompt: ' QUESTION  1 ' }] }]
  const assignments = [-1, 1].map(offset => ({
    type: 'class-test', startsAt: new Date(now + offset), durationMinutes: 60, questions: [fill(4)],
  }))
  assignments.push({ type: 'practice', questions: [{ ...fill(5), type: 'long' }] })
  assert.equal(sundayPaper({ ...options, lessons, assignments }), null)
  assert.equal(sundayPaper(options).questions.length, 3)
})

test('mixes sources, keeps shared context, hides keys and supports repeat grading', () => {
  const assignments = [{
    type: 'class-test', startsAt: new Date(now - 3_600_000), durationMinutes: 60,
    questions: [
      { _id: id(4), type: 'boolean', prompt: 'True?', correctOption: 1, sectionTitle: 'A', sectionInstructions: 'Read this passage.' },
      { _id: id(5), type: 'multiple', prompt: 'Choose two', options: ['a', 'b', 'c', 'd'], correctOptions: [1, 2] },
    ],
  }]
  const paper = sundayPaper({ ...options, assignments })
  assert.deepEqual(sundayPaper({ ...options, assignments, now: now + 1000 }), paper)
  assert.equal(paper.questions.length, 5)
  const visible = practiceQuestions(paper.questions)
  assert.ok(visible.every(q => !('answer' in q || 'correctOption' in q || 'correctOptions' in q)))
  assert.ok(visible.find(q => q.type === 'multiple').prompt.startsWith('Read this passage.'))
  assert.deepEqual(visible.find(q => q.type === 'boolean').options, ['True', 'False'])
  const { answers } = testSubmission.parse({ revision: paper.revision, answers: {
    [id(1)]: 'Yes', [id(2)]: 'yes', [id(3)]: 'yes', [id(4)]: 1, [id(5)]: [2, 1],
  } })
  assert.equal(gradeClassTest(paper.questions, {}).score, 0)
  assert.equal(gradeClassTest(paper.questions, answers).score, 5)
  assert.throws(() => gradeClassTest(paper.questions, { [id(8)]: 'unknown' }))
  const extra = { questions: [fill(6), fill(7), fill(8)] }
  assert.equal(sundayPaper({ ...options, assignments: [...assignments, extra] }).questions.length, 5)
})
