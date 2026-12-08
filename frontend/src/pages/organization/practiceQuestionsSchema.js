import { z } from 'zod'

const prompt = z.string().trim().min(1, 'Enter a question.').max(500)
const answer = z.string().trim().min(1, 'Enter an answer.').max(250)
export const practiceQuestionsSchema = z.array(z.discriminatedUnion('type', [
  z.object({ type: z.literal('mcq'), prompt, options: z.array(answer).length(4), correctOption: z.coerce.number().int().min(0).max(3) }),
  z.object({ type: z.literal('fill'), prompt, answer }),
])).max(20)
