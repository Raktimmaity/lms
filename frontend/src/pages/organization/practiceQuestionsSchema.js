import { z } from 'zod'

const prompt = z.string().trim().min(1, 'Enter a question.').max(500)
const answer = z.string().trim().min(1, 'Enter an answer.').max(250)
export const practiceQuestionsSchema = z.array(z.discriminatedUnion('type', [
  z.object({ type: z.literal('mcq'), prompt, options: z.array(answer).length(4), correctOption: z.coerce.number().int().min(0).max(3) }),
  z.object({ type: z.literal('fill'), prompt, answer }),
])).max(20)

const points = z.number().int().min(1).max(100)
const choice = z.coerce.number().int().min(0).max(3)
const options = z.array(answer).length(4)
export const classTestQuestionsSchema = z.array(z.discriminatedUnion('type', [
  z.object({ type: z.literal('mcq'), prompt, points, options, correctOption: choice }),
  z.object({ type: z.literal('multiple'), prompt, points, options,
    correctOptions: z.array(choice).min(1, 'Select at least one correct choice.').max(4) }),
  z.object({ type: z.literal('boolean'), prompt, points, correctOption: z.coerce.number().int().min(0).max(1) }),
  z.object({ type: z.literal('fill'), prompt, points, answer }),
  z.object({ type: z.literal('short'), prompt, points }),
  z.object({ type: z.literal('long'), prompt, points }),
])).min(1, 'Add at least one test question.').max(20)
