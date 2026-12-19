import { createSlice } from '@reduxjs/toolkit'
import { STORAGE_KEYS } from '@/lib/constants'

const empty = { user: null, role: null, token: null }

/** Restore the mock session after a refresh. Replaced by httpOnly cookies with the real backend. */
export const loadPersistedAuth = () => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth)
    return raw ? { ...empty, ...JSON.parse(raw) } : empty
  } catch {
    return empty
  }
}

export const persistAuth = (auth) => {
  try {
    if (auth.token) window.localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(auth))
    else window.localStorage.removeItem(STORAGE_KEYS.auth)
  } catch {
    /* storage unavailable: session lasts until reload */
  }
}

const authSlice = createSlice({
  name: 'auth',
  initialState: empty,
  reducers: {
    signedIn(state, { payload }) {
      state.user = payload.user
      state.role = payload.user.role
      state.token = payload.token
    },
    signedOut: () => empty,
  },
})

export const { signedIn, signedOut } = authSlice.actions
export default authSlice.reducer

export const selectAuth = (state) => state.auth
export const selectUser = (state) => state.auth.user
export const selectRole = (state) => state.auth.role
export const selectIsAuthenticated = (state) => Boolean(state.auth.token)
