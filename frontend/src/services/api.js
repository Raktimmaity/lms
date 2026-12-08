import axios from 'axios'
import { clearSession, store } from '../store/auth.js'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL?.trim() || '/api',
  withCredentials: true,
  timeout: 10000,
})

const reads = new Map()
const maxReads = 128
let session = store.getState().auth.csrfToken
let generation = 0
let requestOrder = 0

function invalidateReads() {
  reads.clear()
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
}

api.interceptors.request.use((config) => {
  const { csrfToken } = store.getState().auth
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
  if (status === 401 && error.config?.url !== '/auth/login') store.dispatch(clearSession())
  const timedOut = ['ECONNABORTED', 'ETIMEDOUT'].includes(error.code)
  const response = error.response?.data
  const message = typeof response?.message === 'string'
    ? response.message
    : timedOut ? 'The request timed out. Please try again.' : 'The request could not be completed. Please try again.'

  const requestError = new Error(message)
  requestError.status = status
  requestError.errors = response?.errors
  return Promise.reject(requestError)
})

export async function request(path, options = {}) {
  const { refresh, ...config } = options
  const cacheable = session && (config.method ?? 'get').toLowerCase() === 'get' && !config.params && !config.headers && !config.responseType
  const cached = cacheable && !refresh && !config.signal?.aborted ? readCachedRequest(path) : null
  if (cached) return cached.data

  const started = generation
  const order = ++requestOrder
  const response = await api({
    url: path, ...config,
    ...(refresh && { headers: { ...config.headers, 'Cache-Control': 'no-cache' } }),
  })
  const data = response.data.data
  const ttl = Number(response.headers.get('x-lms-cache-ttl'))
  if (cacheable && started === generation && ttl > 0 && (reads.get(path)?.order ?? 0) < order) {
    reads.delete(path)
    if (reads.size >= maxReads) reads.delete(reads.keys().next().value)
    reads.set(path, { data, order, expiresAt: Date.now() + Math.min(ttl, 15_000) })
  }
  return data
}

export function signIn(values) {
  return request('/auth/login', { method: 'post', data: values, headers: { 'X-LMS-Client': 'web' } })
}

export async function signOut() {
  await request('/auth/logout', { method: 'post' })
  store.dispatch(clearSession())
}

export default api
