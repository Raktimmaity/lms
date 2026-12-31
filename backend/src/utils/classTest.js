import { z } from 'zod'
import ApiError from './ApiError.js'
import { objectId } from './validation.js'

const prompt = z.string().trim().min(1).max(500)
const answer = z.string().trim().min(1).max(250)
const points = z.number().int().min(1).max(100)
const option = z.number().int().min(0).max(3)
const options = z.array(answer).length(4)
const multiple = z.array(option).min(1).max(4).refine((indices) => new Set(indices).size === indices.length)
const sectionFields = {
  sectionTitle: z.string().trim().min(1, 'Enter a section title.').max(120).optional(),
  sectionInstructions: z.string().trim().max(5000).optional(),
}
export const testQuestions = z.array(z.discriminatedUnion('type', [
  z.strictObject({ ...sectionFields, type: z.literal('mcq'), prompt, points, options, correctOption: option }),
  z.strictObject({ ...sectionFields, type: z.literal('multiple'), prompt, points, options, correctOptions: multiple }),
  z.strictObject({ ...sectionFields, type: z.literal('boolean'), prompt, points, correctOption: z.number().int().min(0).max(1) }),
  z.strictObject({ ...sectionFields, type: z.literal('fill'), prompt, points, answer }),
  z.strictObject({ ...sectionFields, type: z.literal('short'), prompt, points, answer: z.string().trim().max(3000).optional() }),
  z.strictObject({ ...sectionFields, type: z.literal('long'), prompt, points, answer: z.string().trim().max(3000).optional() }),
])).min(1).max(100)

export const testSubmission = z.strictObject({
  revision: objectId,
  answers: z.record(objectId, z.union([option, multiple, z.string().trim().min(1).max(3000)]))
    .refine((answers) => Object.keys(answers).length <= 100),
  autoSubmitted: z.boolean().default(false),
})

export const testEntryEnd = (test) => new Date(test.startsAt).getTime() + Math.min(test.durationMinutes, 30) * 60_000

export function closedTestResult(test, started) {
  return {
    score: 0, total: test.questions.reduce((total, { points }) => total + points, 0),
    answered: 0, pendingGrading: 0, questionCount: test.questions.length,
    absent: !started, autoSubmitted: started, answersNotReceived: started,
  }
}
// A class test stays open after it starts. Each student gets one attempt, timed from when they start it.
export const attemptStart = (entry) => (entry.startedAt ? new Date(entry.startedAt) : entry._id.getTimestamp()).getTime()
export const attemptEnd = (test, entry) => attemptStart(entry) + test.durationMinutes * 60_000
export const attemptResultAt = (test, entry) => attemptEnd(test, entry) + 5000

export function checkTestEntry(test, now, entry, attemptKey) {
  if (now < test.startsAt.getTime()) throw new ApiError(409, 'This class test has not opened yet.')
  if (entry && attemptKey && entry.attemptKey !== attemptKey) {
    throw new ApiError(409, 'You already started this test. Continue in the original tab.')
  }
  if (entry && now >= attemptEnd(test, entry)) throw new ApiError(409, 'Your time for this class test has ended.')
}

export function testScore(review) {
  return {
    score: review.reduce((total, item) => total + (item.earned ?? 0), 0),
    total: review.reduce((total, item) => total + item.points, 0),
    answered: review.filter(({ answer }) => answer !== null).length,
    pendingGrading: review.filter(({ earned }) => earned === null).length,
  }
}

export function gradeClassTest(questions, answers) {
  const questionIds = new Set(questions.map(({ _id }) => String(_id)))
  const mismatch = () => new ApiError(400, 'An answer does not match the test question.')
  if (Object.keys(answers).some((id) => !questionIds.has(id))) throw mismatch()
  const normalize = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const review = questions.map((question) => {
    const { _id, type, points } = question
    const questionId = String(_id)
    const answer = answers[questionId] ?? null
    const written = type === 'short' || type === 'long'
    const correctAnswer = type === 'multiple' ? question.correctOptions
      : type === 'fill' ? question.answer : question.correctOption ?? null
    let earned = 0
    if (answer !== null) {
      if (written || type === 'fill') {
        if (typeof answer !== 'string' || answer.length > (type === 'long' ? 3000 : type === 'short' ? 500 : 250)) throw mismatch()
        earned = written ? null : normalize(answer) === normalize(correctAnswer) ? points : 0
      } else if (type === 'multiple') {
        if (!Array.isArray(answer)) throw mismatch()
        earned = answer.length === correctAnswer.length && answer.every((choice) => correctAnswer.includes(choice)) ? points : 0
      } else {
        if (typeof answer !== 'number' || (type === 'boolean' && answer > 1)) throw mismatch()
        earned = answer === correctAnswer ? points : 0
      }
    }
    return { questionId, answer, correctAnswer, correct: earned === null ? null : earned === points, points, earned }
  })
  return { ...testScore(review), review }
}
