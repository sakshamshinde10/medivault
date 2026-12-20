import { createSlice } from '@reduxjs/toolkit'

/*
 * The doctor's current viewing session: the credential and its timing, nothing from the patient's
 * records. It lives in sessionStorage so a refresh keeps the viewer open, and is wiped the moment
 * the session ends. Patient data itself only ever sits in the API cache, which is reset then too.
 */
const KEY = 'mv.viewing'

export function loadViewing() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    if (saved?.token && saved?.session?.id) return { ...saved, endedReason: null }
  } catch {
    /* unreadable: start without a session */
  }
  return { token: null, session: null, endedReason: null }
}

export function persistViewing({ token, session }) {
  try {
    if (token && session) sessionStorage.setItem(KEY, JSON.stringify({ token, session }))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* storage blocked: the session simply will not survive a refresh */
  }
}

const slice = createSlice({
  name: 'viewing',
  initialState: loadViewing(),
  reducers: {
    viewingStarted: (_s, { payload }) => ({
      token: payload.token,
      session: payload.session,
      endedReason: null,
    }),
    sessionRefreshed: (s, { payload }) => {
      if (s.session?.id === payload.id) s.session = payload
    },
    viewingEnded: (_s, { payload }) => ({
      token: null,
      session: null,
      endedReason: payload ?? null,
    }),
    endNoticeCleared: (s) => {
      s.endedReason = null
    },
  },
})

export const { viewingStarted, sessionRefreshed, viewingEnded, endNoticeCleared } = slice.actions
export default slice.reducer
export const selectViewing = (state) => state.viewing
export const selectSessionId = (state) => state.viewing.session?.id ?? null
