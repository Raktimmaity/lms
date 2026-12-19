export const cacheTtlHeader = 'X-LMS-Cache-TTL'

const maxEntries = 128
const maxBytes = 128 * 1024
const entries = new Map()
let generation = 0

export function invalidateReadsAfterWrite(req, res, next) {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !/^\/auth\/login\/?$/i.test(req.path)) {
    const json = res.json.bind(res)
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && body?.success) {
        entries.clear()
        generation++
      }
      return json(body)
    }
  }
  next()
}

export function cacheReadFor(ttl) {
  return (req, res, next) => serveCachedRead(req, res, next, ttl)
}

export const cacheRead = cacheReadFor(15_000)
export const cacheDashboardRead = cacheReadFor(60_000)

function serveCachedRead(req, res, next, ttl) {
  if (req.method !== 'GET' || !req.user || /\/(?:attachments|materials)\//.test(req.originalUrl.split('?')[0])) return next()

  if (/\/invitation\/?$/i.test(req.originalUrl.split('?')[0])) return next()

  const scope = req.studentContext?.classes.map(({ _id }) => String(_id)).sort().join(',') ?? ''
  const key = JSON.stringify([
    req.user._id, req.user.role, req.loginOrganization?._id, req.organizationId ?? req.studentContext?.organizationId,
    req.studentContext?.student._id, scope, req.originalUrl,
  ])
  const cached = entries.get(key)
  const remaining = cached ? cached.expiresAt - Date.now() : 0

  if (remaining > 0 && !req.get('Cache-Control')?.includes('no-cache')) {
    res.set(cacheTtlHeader, String(remaining))
    return res.type('json').send(cached.payload)
  }
  if (cached) entries.delete(key)

  const started = generation
  const json = res.json.bind(res)
  res.json = (body) => {
    if (res.statusCode === 200 && body?.success && started === generation) {
      const payload = JSON.stringify(body)
      if (Buffer.byteLength(payload) <= maxBytes) {
        entries.delete(key)
        if (entries.size >= maxEntries) entries.delete(entries.keys().next().value)
        entries.set(key, { payload, expiresAt: Date.now() + ttl })
        res.set(cacheTtlHeader, String(ttl))
      }
    }
    return json(body)
  }
  next()
}
