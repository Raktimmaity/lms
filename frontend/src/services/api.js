import axios from 'axios'
import { clearSession, store } from '../store/auth.js'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL?.trim() || '/api',
  withCredentials: true,
  timeout: 10000,
})

api.interceptors.request.use((config) => {
  const { csrfToken } = store.getState().auth
  if (csrfToken && ['post', 'patch', 'put', 'delete'].includes(config.method)) {
    config.headers.set('X-CSRF-Token', csrfToken)
  }
  return config
})

api.interceptors.response.use(undefined, (error) => {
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
  const response = await api({ url: path, ...options })
  return response.data.data
}

export function signIn(values) {
  return request('/auth/login', { method: 'post', data: values, headers: { 'X-LMS-Client': 'web' } })
}

export async function signOut() {
  await request('/auth/logout', { method: 'post' })
  store.dispatch(clearSession())
}

export default api
