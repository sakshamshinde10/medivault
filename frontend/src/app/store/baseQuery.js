import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { signedOut, tokenRefreshed } from '@/features/auth/authSlice'
import { viewingEnded } from '@/features/viewing/viewingSlice'

export const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1'
export const authTimeout = 65_000

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiUrl,
  // The refresh token is an httpOnly cookie; the browser only sends it when asked to.
  credentials: 'include',
  timeout: 25_000,
  prepareHeaders: (headers, { getState, arg }) => {
    const { token } = getState().auth
    if (token) headers.set('Authorization', `Bearer ${token}`)
    // The viewing-session credential only ever goes to the doctor endpoints.
    const url = typeof arg === 'string' ? arg : arg?.url
    const viewing = getState().viewing?.token
    if (viewing && !headers.has('X-Viewing-Session') && url?.startsWith('/doctor'))
      headers.set('X-Viewing-Session', viewing)
    return headers
  },
})

// One refresh at a time: several requests can hit an expired token together, and the refresh
// token is single-use.
let refreshing = null

async function refreshSession(api, extra) {
  const auth = api.getState().auth
  const result = await rawBaseQuery({ url: '/auth/refresh', method: 'POST', timeout: authTimeout }, api, extra)
  if (result.data?.token && result.data.user?.id === auth.user?.id && api.getState().auth === auth) {
    api.dispatch(tokenRefreshed(result.data))
    return true
  }
  return false
}

/** Calls the real Express API; on an expired access token, refreshes silently once and retries. */
const realBaseQuery = async (args, api, extra) => {
  const auth = api.getState().auth
  let result = await rawBaseQuery(args, api, extra)
  const code = result.error?.status === 401 ? result.error.data?.code : null

  if (code === 'TOKEN_EXPIRED') {
    const current = api.getState().auth
    if (!current.token || current.user?.id !== auth.user?.id) return result
    if (current.token !== auth.token) return rawBaseQuery(args, api, extra)
    refreshing ??= refreshSession(api, extra).finally(() => {
      refreshing = null
    })
    if (await refreshing) {
      if (api.getState().auth.user?.id === auth.user?.id && api.getState().auth.token) {
        result = await rawBaseQuery(args, api, extra)
      }
    } else if (api.getState().auth === auth) api.dispatch(signedOut())
  } else if (['UNAUTHENTICATED', 'AUTH_REVOKED'].includes(code) && api.getState().auth === auth) {
    api.dispatch(signedOut())
  }
  return result
}

const SESSION_ENDED = new Set([
  'SESSION_ENDED',
  'SESSION_IDLE',
  'SESSION_EXPIRED',
  'REVOKED',
  'EXPIRED',
])

/** Any sign that the server ended the viewing session wipes it here too, on the same response. */
const guarded = (inner) => async (args, api, extra) => {
  const original = api.getState().viewing?.token
  const result = await inner(args, api, extra)
  const request = typeof args === 'string' ? { url: args } : args
  const code = result.error?.data?.code
  const holds = Boolean(api.getState().viewing?.token)
  // Opening a different record fails with its own REVOKED/EXPIRED; that must not end this one.
  const opening = request.url === '/doctor/sessions' && request.method === 'POST'
  if (
    holds &&
    original === api.getState().viewing.token &&
    request.url.startsWith('/doctor/') &&
    !request.url.startsWith('/doctor/qr') &&
    !opening &&
    (SESSION_ENDED.has(code) || (code === 'SESSION_REQUIRED' && result.error.status === 401))
  ) {
    api.dispatch(viewingEnded(code === 'EXPIRED' ? 'SESSION_EXPIRED' : code))
  }
  return result
}

export const baseQuery = guarded(realBaseQuery)
