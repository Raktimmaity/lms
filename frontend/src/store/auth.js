import { configureStore, createSlice } from '@reduxjs/toolkit'

const loginKey = 'lms-organization-login'

function rememberedOrganization() {
  try {
    return globalThis.localStorage?.getItem(loginKey) ?? null
  } catch {
    return null
  }
}

const auth = createSlice({
  name: 'auth',
  initialState: { user: null, csrfToken: null, organizationCode: rememberedOrganization(), status: 'loading' },
  reducers: {
    setSession: (_state, { payload }) => ({ ...payload, organizationCode: payload.organizationCode ?? null, status: 'ready' }),
    updateTeacherProfile: (state, { payload }) => {
      if (state.user?._id === payload._id && state.user?.role === 'TEACHER') {
        state.user.name = payload.name
        state.user.email = payload.email
      }
    },
    updateAdminProfile: (state, { payload }) => {
      if (state.user?._id === payload._id && state.user?.role === 'SUPER_ADMIN') {
        state.user.name = payload.name
        state.user.email = payload.email
        state.user.mobile = payload.mobile
      }
    },
    clearSession: (state) => ({ ...state, user: null, csrfToken: null, status: 'ready' }),
    sessionFailed: (state) => ({ ...state, user: null, csrfToken: null, status: 'error' }),
    sessionLoading: (state) => ({ ...state, user: null, csrfToken: null, status: 'loading' }),
  },
})

export const { setSession, updateTeacherProfile, updateAdminProfile, clearSession, sessionFailed, sessionLoading } = auth.actions
export const store = configureStore({ reducer: { auth: auth.reducer }, devTools: import.meta.env.DEV })

let lastOrganization = store.getState().auth.organizationCode
store.subscribe(() => {
  const { user, organizationCode } = store.getState().auth
  if (!user || lastOrganization === organizationCode) return
  lastOrganization = organizationCode
  try {
    if (organizationCode) globalThis.localStorage?.setItem(loginKey, organizationCode)
    else globalThis.localStorage?.removeItem(loginKey)
  } catch {
    // The current session still retains the organization if storage is unavailable.
  }
})

export function organizationLoginPath(code) {
  return code ? `/login/${encodeURIComponent(code)}` : '/login'
}

export function homeFor(user, organizationCode) {
  if (!user) return organizationLoginPath(organizationCode)
  if (user.mustChangePassword) return '/change-password'
  if (user.role === 'SUPER_ADMIN') return '/super-admin/dashboard'
  return user.role === 'TEACHER' ? '/organization/dashboard' : '/student'
}
