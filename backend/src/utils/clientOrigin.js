import { isIPv4 } from 'node:net'

export function isClientOrigin(env, origin) {
  if (origin === env.CLIENT_URL || env.EXTRA_CLIENT_ORIGINS?.includes(origin)) return true
  if (env.NODE_ENV !== 'development' || typeof origin !== 'string') return false

  const candidate = URL.parse(origin)
  const configured = new URL(env.CLIENT_URL)
  if (!candidate || candidate.origin !== origin ||
    (candidate.protocol !== configured.protocol && candidate.protocol !== 'https:') ||
    candidate.port !== configured.port || !isIPv4(candidate.hostname)) return false

  const [first, second] = candidate.hostname.split('.').map(Number)
  return first === 127 || first === 10 || (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
}
