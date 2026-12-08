import { z } from 'zod'
import ApiError from './ApiError.js'
import { objectId } from './validation.js'

const answer = z.string().trim().min(1, 'Enter an answer.').max(250)
const prompt = z.string().trim().min(1, 'Enter a question.').max(500)
export const practiceQuestion = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('mcq'), prompt, options: z.array(answer).length(4),
    correctOption: z.number().int().min(0).max(3),
  }),
  z.strictObject({ type: z.literal('fill'), prompt, answer }),
])

export const practiceSubmission = z.strictObject({
  revision: z.string().max(40),
  answers: z.record(objectId, z.union([z.number().int().min(0).max(3), z.string().trim().min(1).max(250)]))
    .refine((answers) => Object.keys(answers).length <= 20, 'Too many answers submitted.'),
})

export function practiceQuestions(questions) {
  return questions.map(({ _id, type, prompt, options }) => ({ _id, type, prompt, options }))
}

export function gradePractice(questions, answers) {
  const byId = new Map(questions.map((question) => [String(question._id), question]))
  const normalize = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const submitted = Object.keys(answers)
  if (submitted.some((id) => !byId.has(id))) {
    throw new ApiError(400, 'An answer does not match the practice exam.')
  }
  const review = [...byId].map(([questionId, question]) => {
    const multipleChoice = question.type === 'mcq'
    const correctAnswer = multipleChoice ? question.correctOption : question.answer
    const answer = answers[questionId] ?? null
    if (answer !== null && typeof answer !== (multipleChoice ? 'number' : 'string')) {
      throw new ApiError(400, 'An answer does not match the practice exam.')
    }
    const correct = answer !== null && (multipleChoice ? answer === correctAnswer : normalize(answer) === normalize(correctAnswer))
    return { questionId, answer, correctAnswer, correct }
  })
  return { score: review.filter(({ correct }) => correct).length, total: review.length, answered: submitted.length, review }
}
