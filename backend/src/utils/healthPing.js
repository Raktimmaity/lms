export function startHealthPing(baseUrl) {
  if (!baseUrl) return

  const url = new URL('/api/health', baseUrl)
  const controller = new AbortController()
  const timer = setInterval(async () => {
    try {
      const response = await fetch(url, {
        method: 'HEAD',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      })
      if (!response.ok) console.warn('Health ping returned HTTP', response.status)
    } catch (error) {
      if (!controller.signal.aborted) console.warn('Health ping failed:', error.message)
    }
  }, 15000)
  timer.unref()

  return () => {
    clearInterval(timer)
    controller.abort()
  }
}
