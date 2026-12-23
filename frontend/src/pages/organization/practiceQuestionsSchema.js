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
const sectionFields = {
  sectionTitle: z.string().trim().min(1, 'Enter a section title.').max(120).optional(),
  sectionInstructions: z.string().trim().max(5000).optional(),
}
export const classTestQuestionsSchema = z.array(z.discriminatedUnion('type', [
  z.object({ ...sectionFields, type: z.literal('mcq'), prompt, points, options, correctOption: choice }),
  z.object({ ...sectionFields, type: z.literal('multiple'), prompt, points, options,
    correctOptions: z.array(choice).min(1, 'Select at least one correct choice.').max(4) }),
  z.object({ ...sectionFields, type: z.literal('boolean'), prompt, points, correctOption: z.coerce.number().int().min(0).max(1) }),
  z.object({ ...sectionFields, type: z.literal('fill'), prompt, points, answer }),
  z.object({ ...sectionFields, type: z.literal('short'), prompt, points, answer: z.string().trim().max(3000).optional() }),
  z.object({ ...sectionFields, type: z.literal('long'), prompt, points, answer: z.string().trim().max(3000).optional() }),
])).min(1, 'Add at least one test question.').max(100)
