import { useEffect, useMemo, useState } from 'react'
import { request } from '../services/api.js'

const storageKey = 'lms-login-branding'
const maxAge = 7 * 24 * 60 * 60 * 1000

function readBranding() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey))
    return Array.isArray(entries) ? entries.filter((entry) => (
      entry?.expiresAt > Date.now() && typeof entry.data?.name === 'string'
    )) : []
  } catch {
    return []
  }
}

function saveBranding(code, data) {
  const entries = readBranding().filter((entry) => entry.code !== code)
  if (data) entries.unshift({ code, data, expiresAt: Date.now() + maxAge })

  try {
    localStorage.setItem(storageKey, JSON.stringify(entries.slice(0, 3)))
  } catch {
    // Large uploaded logos can exceed the available space when stored together.
    try {
      localStorage.setItem(storageKey, JSON.stringify(entries.slice(0, 1)))
    } catch {
      // The fetched branding is still available for this visit.
    }
  }
}

export function useLoginBranding(code) {
  const cached = useMemo(() => code && readBranding().find((entry) => entry.code === code)?.data, [code])
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!code) return
    const controller = new AbortController()
    const { signal } = controller
    let retryTimer

    async function load(allowRetry) {
      try {
        const data = await request(`/auth/organizations/${encodeURIComponent(code)}`, { signal, timeout: 30000 })
        if (signal.aborted) return
        saveBranding(code, data)
        setResult({ code, data })
      } catch (error) {
        if (signal.aborted) return
        if (error.status === 404 || error.status === 400) {
          saveBranding(code)
          setResult({ code, unavailable: error.message })
        } else if (allowRetry && (!error.status || error.status >= 500)) {
          retryTimer = setTimeout(() => load(false), 2000)
        }
      }
    }

    void load(true)
    return () => {
      controller.abort()
      clearTimeout(retryTimer)
    }
  }, [code])

  return result && result.code === code ? result : { data: cached }
}
