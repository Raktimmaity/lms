import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'
import { phoneKeyPattern } from '../utils/phoneProtection.js'

const envFile = fileURLToPath(new URL('../../.env', import.meta.url))

const schema = z.object({
  PORT: z.string().trim().regex(/^\d+$/).transform(Number).pipe(
    z.number().int().min(1).max(65535),
  ).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLIENT_URL: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value)
    return value === url.origin
  }, 'Use a single HTTP(S) origin without a trailing slash.').default('http://localhost:5173'),
  // Extra frontend origins allowed by CORS, comma separated (e.g. http://localhost:5173).
  EXTRA_CLIENT_ORIGINS: z.string().default('').transform((value) => value.split(',')
    .map((item) => item.trim().replace(/\/+$/, '')).filter(Boolean)),
  MONGODB_URI: z.string().trim().regex(
    /^mongodb(?:\+srv)?:\/\/[^/?#\s<>]+\/english_tuition_lms(?:\?[^#\s<>]*)?$/,
  ),
  JWT_SECRET: z.string().min(32).optional(),
  PHONE_DATA_KEY: z.string().regex(phoneKeyPattern),
  WEB_PUSH_PUBLIC_KEY: z.string().regex(/^[\w-]{87}$/).optional(),
  WEB_PUSH_PRIVATE_KEY: z.string().regex(/^[\w-]{43}$/).optional(),
  WEB_PUSH_SUBJECT: z.url({ protocol: /^(mailto|https)$/ }).optional(),
})

export function loadEnv({ requireJwt = true } = {}) {
  const { error } = dotenv.config({ path: envFile, quiet: true })
  if (error && error.code !== 'ENOENT') {
    throw new Error('Could not load the backend environment file.')
  }

  const result = schema.safeParse({
    ...process.env,
    JWT_SECRET: process.env.JWT_SECRET || undefined,
    WEB_PUSH_PUBLIC_KEY: process.env.WEB_PUSH_PUBLIC_KEY || undefined,
    WEB_PUSH_PRIVATE_KEY: process.env.WEB_PUSH_PRIVATE_KEY || undefined,
    WEB_PUSH_SUBJECT: process.env.WEB_PUSH_SUBJECT || undefined,
  })
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map(({ path }) => path[0]))]
    const databaseHint = fields.includes('MONGODB_URI')
      ? ' Set MONGODB_URI in backend/.env and include /english_tuition_lms in the URI.'
      : ''
    throw new Error(`Invalid backend configuration for ${fields.join(', ')}.${databaseHint}`)
  }

  if (requireJwt && !result.data.JWT_SECRET) {
    throw new Error('Set JWT_SECRET to a random value of at least 32 characters in backend/.env.')
  }
  const push = [result.data.WEB_PUSH_PUBLIC_KEY, result.data.WEB_PUSH_PRIVATE_KEY, result.data.WEB_PUSH_SUBJECT]
  if (push.some(Boolean) && !push.every(Boolean)) throw new Error('Configure all three WEB_PUSH settings together.')
  return result.data
}
