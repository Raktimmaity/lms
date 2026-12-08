import { z } from 'zod'
import ApiError from './ApiError.js'

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid ID.')
export const name = z.string().trim().min(1).max(120)
export const primarySubject = z.string().trim().min(1, 'Enter a primary subject.').max(60)
export const username = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,39}$/, 'Use 3–40 letters, digits, dots, underscores or hyphens.')
export const email = z.email().max(254)
export const mobile = z.string().trim().transform((value) => value.replace(/[ ()-]/g, '')).pipe(z.string().regex(/^\+?\d{7,15}$/))
export const password = z.string().min(4, 'Use at least 4 characters.').refine(
  (value) => Buffer.byteLength(value) <= 72,
  'Use at most 72 UTF-8 bytes.',
)

export const paging = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
}

export function parse(schema, value) {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0].message, result.error.issues.map(({ path, message }) => ({
      field: path.join('.'), message,
    })))
  }
  return result.data
}

export function literalSearch(value) {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
}

export function parsePatch(schema, value) {
  const parsed = parse(schema.partial(), value)
  return Object.fromEntries(Object.keys(value).map((key) => [key, parsed[key]]))
}

export async function paginate(Model, filter, { page, limit }, select, sort = { createdAt: -1, _id: -1 }) {
  const [items, total] = await Promise.all([
    Model.find(filter).select(select).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Model.countDocuments(filter),
  ])
  return { items, total, page, limit }
}
