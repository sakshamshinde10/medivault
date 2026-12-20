import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { signedOut, tokenRefreshed } from '@/features/auth/authSlice'
import { viewingEnded } from '@/features/viewing/viewingSlice'
import { mockBaseQuery } from './mockBaseQuery'

export const useMock = import.meta.env.VITE_USE_MOCK_API !== 'false'
export const apiUrl = import.meta.env.VITE_API_URL ?? '/api'

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiUrl,
  // The refresh token is an httpOnly cookie; the browser only sends it when asked to.
  credentials: 'include',
  prepareHeaders: (headers, { getState, arg }) => {
    const { token } = getState().auth
    if (token) headers.set('Authorization', `Bearer ${token}`)
    // The viewing-session credential only ever goes to the doctor endpoints.
    const url = typeof arg === 'string' ? arg : arg?.url
    const viewing = getState().viewing?.token
    if (viewing && url?.startsWith('/doctor')) headers.set('X-Viewing-Session', viewing)
    return headers
  },
})

// One refresh at a time: several requests can hit an expired token together, and the refresh
// token is single-use.
let refreshing = null

async function refreshSession(api, extra) {
  const result = await rawBaseQuery({ url: '/auth/refresh', method: 'POST' }, api, extra)
  if (result.data?.token) {
    api.dispatch(tokenRefreshed({ user: result.data.user, token: result.data.token }))
    return true
  }
  return false
}

/** Calls the API; on an expired access token, refreshes silently once and retries. */
const realBaseQuery = async (args, api, extra) => {
  let result = await rawBaseQuery(args, api, extra)
  const code = result.error?.status === 401 ? result.error.data?.code : null

  if (code === 'TOKEN_EXPIRED') {
    refreshing ??= refreshSession(api, extra).finally(() => {
      refreshing = null
    })
    if (await refreshing) result = await rawBaseQuery(args, api, extra)
    else api.dispatch(signedOut())
  } else if (code === 'UNAUTHENTICATED') {
    api.dispatch(signedOut())
  }
  return result
}

/**
 * The only place that decides where data comes from.
 * Set VITE_USE_MOCK_API=false to talk to the Express backend; no component or endpoint changes.
 */
const SESSION_ENDED = new Set([
  'SESSION_ENDED',
  'SESSION_IDLE',
  'SESSION_EXPIRED',
  'REVOKED',
  'EXPIRED',
])

/** Any sign that the server ended the viewing session wipes it here too, on the same response. */
const guarded = (inner) => async (args, api, extra) => {
  const result = await inner(args, api, extra)
  const request = typeof args === 'string' ? { url: args } : args
  const code = result.error?.data?.code
  const holds = Boolean(api.getState().viewing?.token)
  // Opening a different record fails with its own REVOKED/EXPIRED; that must not end this one.
  const opening = request.url === '/doctor/sessions' && request.method === 'POST'
  if (
    holds &&
    !opening &&
    (SESSION_ENDED.has(code) || (code === 'SESSION_REQUIRED' && result.error.status === 401))
  ) {
    api.dispatch(viewingEnded(code))
  }
  return result
}

export const baseQuery = guarded(useMock ? mockBaseQuery : realBaseQuery)
