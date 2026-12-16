import Organization from '../models/Organization.js'
import ApiError from './ApiError.js'

const entries = new Map()
const ttl = 5 * 60 * 1000
const maxEntries = 24

export function clearLoginBranding(code) {
  entries.delete(code)
}

export function loadLoginBranding(code) {
  const cached = entries.get(code)
  if (cached && cached.expiresAt > Date.now()) return cached.result

  const entry = { expiresAt: Infinity }
  entry.result = Organization.findOne({ organizationCode: code, status: 'ACTIVE' })
    .select('name logo -_id +uploadedLogo').lean().exec()
    .then((organization) => {
      if (!organization) throw new ApiError(404, 'This organization login link is unavailable.')
      entry.expiresAt = Date.now() + ttl
      return { name: organization.name, logo: organization.uploadedLogo || organization.logo }
    })
    .catch((error) => {
      if (entries.get(code) === entry) entries.delete(code)
      throw error
    })

  entries.delete(code)
  if (entries.size >= maxEntries) entries.delete(entries.keys().next().value)
  entries.set(code, entry)
  return entry.result
}
