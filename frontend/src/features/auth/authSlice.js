import { createSlice } from '@reduxjs/toolkit'
import { STORAGE_KEYS } from '@/lib/constants'

const empty = { user: null, role: null, token: null, stayLoggedIn: false, verified: false }

/**
 * Restores the session after a page refresh. Only the short-lived access token is kept here; the
 * long-lived refresh token lives in an httpOnly cookie that scripts cannot read.
 */
export const loadPersistedAuth = () => {
  try {
    const raw =
      window.sessionStorage.getItem(STORAGE_KEYS.auth) ??
      window.localStorage.getItem(STORAGE_KEYS.auth)
    return raw ? { ...empty, ...JSON.parse(raw), verified: false } : empty
  } catch {
    return empty
  }
}

export const persistAuth = (auth) => {
  try {
    const { localStorage, sessionStorage } = window
    if (auth.token) {
      const storage = auth.stayLoggedIn ? localStorage : sessionStorage
      const other = auth.stayLoggedIn ? sessionStorage : localStorage
      other.removeItem(STORAGE_KEYS.auth)
      storage.setItem(STORAGE_KEYS.auth, JSON.stringify({
        token: auth.token, user: auth.user, role: auth.role, stayLoggedIn: auth.stayLoggedIn,
      }))
    } else {
      localStorage.removeItem(STORAGE_KEYS.auth)
      sessionStorage.removeItem(STORAGE_KEYS.auth)
    }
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
      state.stayLoggedIn = Boolean(payload.stayLoggedIn)
      state.verified = true
    },
    // Silent refresh: new access token (and a fresh copy of the user), same session.
    tokenRefreshed(state, { payload }) {
      state.user = payload.user
      state.role = payload.user.role
      state.token = payload.token
    },
    sessionVerified(state, { payload }) {
      if (state.user?.id !== payload.id) return
      state.user = payload
      state.role = payload.role
      state.verified = true
    },
    profileCompleted(state) {
      if (state.user?.role === 'patient') state.user.profileComplete = true
    },
    signedOut: () => empty,
  },
})

export const { signedIn, tokenRefreshed, sessionVerified, profileCompleted, signedOut } = authSlice.actions
export default authSlice.reducer

export const selectAuth = (state) => state.auth
export const selectUser = (state) => state.auth.user
export const selectRole = (state) => state.auth.role
export const selectIsAuthenticated = (state) => Boolean(state.auth.token)
