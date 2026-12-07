import { configureStore, createSlice } from '@reduxjs/toolkit'

const auth = createSlice({
  name: 'auth',
  initialState: { user: null, csrfToken: null, status: 'loading' },
  reducers: {
    setSession: (_state, { payload }) => ({ ...payload, status: 'ready' }),
    clearSession: () => ({ user: null, csrfToken: null, status: 'ready' }),
    sessionFailed: () => ({ user: null, csrfToken: null, status: 'error' }),
    sessionLoading: () => ({ user: null, csrfToken: null, status: 'loading' }),
  },
})

export const { setSession, clearSession, sessionFailed, sessionLoading } = auth.actions
export const store = configureStore({ reducer: { auth: auth.reducer }, devTools: import.meta.env.DEV })

export function homeFor(user) {
  if (!user) return '/login'
  if (user.mustChangePassword) return '/change-password'
  if (user.role === 'SUPER_ADMIN') return '/super-admin/dashboard'
  return user.role === 'TEACHER' ? '/organization/dashboard' : '/student'
}
