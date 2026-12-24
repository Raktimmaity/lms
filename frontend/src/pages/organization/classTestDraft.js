import { useEffect } from 'react'
import { z } from 'zod'

// Drafts can contain unfinished questions and empty numeric fields.
const numeric = z.number().nullable()
const choice = z.union([z.string(), z.number()])
const draftSchema = z.object({
  step: z.number().int().min(0).max(3),
  values: z.object({
    type: z.literal('class-test'),
    className: z.string(),
    chapter: z.string().optional(),
    topic: z.string().optional(),
    title: z.string(),
    instructions: z.string(),
    startsAt: z.string(),
    durationMinutes: numeric,
    questions: z.array(z.object({
      type: z.enum(['mcq', 'multiple', 'boolean', 'fill', 'short', 'long']),
      prompt: z.string(),
      sectionTitle: z.string().optional(),
      sectionInstructions: z.string().optional(),
      points: numeric,
      options: z.array(z.string()).optional(),
      correctOption: choice.optional(),
      correctOptions: z.array(choice).optional(),
      answer: z.string().optional(),
    })).max(100),
  }),
})

export function readTestDraft(key) {
  if (!key) return null
  try {
    const draft = draftSchema.parse(JSON.parse(sessionStorage.getItem(key)))
    if (draft.step >= 2 && !Number.isFinite(Date.parse(draft.values.startsAt + ':00+05:30'))) draft.step = 1
    return draft
  } catch {
    return null
  }
}

export function clearTestDraft(key) {
  if (!key) return
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Browser storage may be disabled.
  }
}

export function useTestDraft(key, step, getValues, subscribe) {
  useEffect(() => {
    if (!key) return
    function save() {
      try {
        sessionStorage.setItem(key, JSON.stringify({ step, values: getValues() }))
      } catch {
        // Keep the editor usable even when tab storage is unavailable.
      }
    }
    save()
    const unsubscribe = subscribe({ formState: { values: true }, callback: save })
    window.addEventListener('pagehide', save)
    return () => {
      unsubscribe()
      window.removeEventListener('pagehide', save)
    }
  }, [key, step, getValues, subscribe])
}
