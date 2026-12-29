import { API_URL } from '../config/apiUrl.js'
import axios from 'axios'
import { clearSession, store } from '../store/auth.js'

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 10000,
})

const reads = new Map()
const pendingReads = new Map()
const sharedReadPath = /^\/(?:super-admin\/dashboard|batches(?:\/[a-f\d]{24}|\/access-options)?|organization\/workspaces(?:\/[^/]+\/(?:dashboard|class-types|class-options|grades|students|doubts|study-feedback(?:\/classes)?|student-progress(?:\/(?:classes|[a-f\d]{24}))?|homework(?:\/(?:classes|[a-f\d]{24}\/submissions))?|batches\/(?:access-options|[a-f\d]{24}(?:\/(?:lesson-plans|invitation|study-feedback))?)))?)(?:\?|$)/i
const maxReads = 128
const dailyWordPath = '/student/word-of-the-day'
const fileReads = new Map()
const pendingFileReads = new Map()
const maxFileCacheBytes = 24 * 1024 * 1024
let fileCacheBytes = 0
let session = store.getState().auth.csrfToken
let generation = 0
let requestOrder = 0

function invalidateReads() {
  reads.clear()
  pendingReads.clear()
  fileReads.clear()
  pendingFileReads.clear()
  fileCacheBytes = 0
  generation++
}

store.subscribe(() => {
  const token = store.getState().auth.csrfToken
  if (token !== session) {
    session = token
    invalidateReads()
  }
})

export function readCachedRequest(path) {
  const entry = reads.get(path)
  if (entry && entry.expiresAt > Date.now()) return entry
  if (entry) reads.delete(path)
}

export function clearCachedRequest(path) {
  reads.delete(path)
  pendingReads.delete(path)
}

function evictFileRead(key) {
  const entry = fileReads.get(key)
  if (!entry) return
  fileCacheBytes -= entry.size
  fileReads.delete(key)
}

export async function readPreviewFile(path, { previewText = false } = {}) {
  const cacheable = !path.startsWith('/room-invitations/')
  const key = `${previewText ? 'text' : 'binary'}:${path}`
  const cached = fileReads.get(key)
  if (cached?.expiresAt > Date.now()) {
    fileReads.delete(key)
    fileReads.set(key, cached)
    return cached.file
  }
  evictFileRead(key)
  if (pendingFileReads.has(key)) return pendingFileReads.get(key)

  const started = generation
  const pending = api.get(path, {
    ...(previewText ? { params: { preview: 'text' }, responseType: 'json' } : { responseType: 'arraybuffer' }),
    timeout: 45000,
  }).then((response) => {
    const file = previewText ? { text: response.data.data.text }
      : { data: response.data, type: response.headers.get('content-type') }
    const size = previewText ? file.text.length * 2 : file.data.byteLength
    if (cacheable && session && started === generation && size <= maxFileCacheBytes) {
      while (fileReads.size >= 32 || fileCacheBytes + size > maxFileCacheBytes) {
        evictFileRead(fileReads.keys().next().value)
      }
      fileReads.set(key, { file, size, expiresAt: Date.now() + 60_000 })
      fileCacheBytes += size
    }
    return file
  }).finally(() => {
    if (pendingFileReads.get(key) === pending) pendingFileReads.delete(key)
  })
  pendingFileReads.set(key, pending)
  return pending
}

api.interceptors.request.use((config) => {
  const { csrfToken } = store.getState().auth
  config.sessionAtRequest = csrfToken
  if (csrfToken && ['post', 'patch', 'put', 'delete'].includes(config.method)) {
    config.headers.set('X-CSRF-Token', csrfToken)
  }
  return config
})

api.interceptors.response.use((response) => {
  if (['post', 'put', 'patch', 'delete'].includes(response.config.method)) invalidateReads()
  return response
}, (error) => {
  if (!axios.isAxiosError(error) || axios.isCancel(error)) return Promise.reject(error)

  const status = error.response?.status
  const timedOut = ['ECONNABORTED', 'ETIMEDOUT'].includes(error.code)
  const response = error.response?.data
  const sessionUnavailable = status === 401 && (response?.errors?.code === 'SESSION_UNAVAILABLE'
    || response?.message === 'Your session is unavailable or expired. Sign in again.'
    || response?.message === 'Your organization session is unavailable. Sign in again using its login link.')
  if (sessionUnavailable && error.config?.url !== '/auth/me' && error.config?.sessionAtRequest
    && error.config.sessionAtRequest === store.getState().auth.csrfToken) {
    store.dispatch(clearSession())
  }
  const message = typeof response?.message === 'string'
    ? response.message
    : timedOut ? 'The request timed out. Please try again.' : 'The request could not be completed. Please try again.'

  const requestError = new Error(message)
  requestError.status = status
  requestError.sessionUnavailable = sessionUnavailable
  requestError.errors = response?.errors
  return Promise.reject(requestError)
})

// A component can stop waiting without cancelling another component's request.
function waitForRead(pending, signal) {
  if (!signal) return pending
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}

export async function request(path, options = {}) {
  const { refresh, revalidate, ...config } = options
  const cacheable = session && (config.method ?? 'get').toLowerCase() === 'get' && !config.params && !config.headers && !config.responseType
  const cached = cacheable && !refresh && !revalidate && !config.signal?.aborted ? readCachedRequest(path) : null
  if (cached) return cached.data

  if (cacheable && sharedReadPath.test(path) && Object.keys(config).every((key) => key === 'signal' || key === 'method')) {
    config.signal?.throwIfAborted()
    let pending = pendingReads.get(path)
    if (!pending || refresh) {
      pending = fetchData(path, {}, refresh, cacheable).finally(() => {
        if (pendingReads.get(path) === pending) pendingReads.delete(path)
      })
      pendingReads.set(path, pending)
    }
    return waitForRead(pending, config.signal)
  }
  return fetchData(path, config, refresh, cacheable)
}

async function fetchData(path, config, refresh, cacheable) {

  const started = generation
  const requestedAt = Date.now()
  const order = ++requestOrder
  const response = await api({
    url: path, ...config,
    ...(refresh && { headers: { ...config.headers, 'Cache-Control': 'no-cache' } }),
  })
  const data = response.data.data
  const ttl = Number(response.headers.get('x-lms-cache-ttl'))
  const expiresAt = path === dailyWordPath
    ? requestedAt + Math.min(ttl, 86_400_000)
    : requestedAt + Math.min(ttl, 60_000)
  if (cacheable && started === generation && expiresAt > Date.now() && (reads.get(path)?.order ?? 0) < order) {
    reads.delete(path)
    if (reads.size >= maxReads) reads.delete(reads.keys().next().value)
    reads.set(path, { data, order, expiresAt })
  }
  return data
}

export function signIn(values) {
  return request('/auth/login', {
    method: 'post',
    data: values,
    headers: { 'X-LMS-Client': 'web' },
    timeout: 30_000,
  })
}

export async function signOut() {
  let pushEndpoint
  if (['STUDENT', 'TEACHER'].includes(store.getState().auth.user?.role) && navigator.serviceWorker) {
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = await registration?.pushManager?.getSubscription()
      pushEndpoint = subscription?.endpoint
    } catch {
      // The account can still sign out if browser push is unavailable.
    }
  }
  await request('/auth/logout', { method: 'post', ...(pushEndpoint && { data: { pushEndpoint } }) })
  store.dispatch(clearSession())
}

export default api
