import { fetchBaseQuery } from '@reduxjs/toolkit/query/react'
import { mockBaseQuery } from './mockBaseQuery'

const useMock = import.meta.env.VITE_USE_MOCK_API !== 'false'

const realBaseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL ?? '/api',
  prepareHeaders: (headers, { getState }) => {
    const { token } = getState().auth
    if (token) headers.set('Authorization', `Bearer ${token}`)
    return headers
  },
})

/**
 * The only place that decides where data comes from.
 * Set VITE_USE_MOCK_API=false to talk to the Express backend; no component or endpoint changes.
 */
export const baseQuery = useMock ? mockBaseQuery : realBaseQuery
