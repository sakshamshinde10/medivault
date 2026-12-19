import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { signedOut, tokenRefreshed } from '@/features/auth/authSlice'
import { mockBaseQuery } from './mockBaseQuery'

export const useMock = import.meta.env.VITE_USE_MOCK_API !== 'false'
export const apiUrl = import.meta.env.VITE_API_URL ?? '/api'

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiUrl,
  // The refresh token is an httpOnly cookie; the browser only sends it when asked to.
  credentials: 'include',
  prepareHeaders: (headers, { getState }) => {
    const { token } = getState().auth
    if (token) headers.set('Authorization', `Bearer ${token}`)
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
export const baseQuery = useMock ? mockBaseQuery : realBaseQuery
