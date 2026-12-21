import { baseApi } from '@/app/store/baseApi'
import { authTimeout } from '@/app/store/baseQuery'

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body, timeout: authTimeout }),
    }),
    enrollPhone: build.mutation({
      query: (body) => ({ url: '/auth/enroll-phone', method: 'POST', body, timeout: authTimeout }),
    }),
    register: build.mutation({
      query: (body) => ({ url: '/auth/register', method: 'POST', body, timeout: authTimeout }),
    }),
    me: build.query({
      query: () => ({ url: '/auth/me', timeout: authTimeout }),
    }),
  }),
})

export const { useLoginMutation, useEnrollPhoneMutation, useRegisterMutation, useMeQuery } = authApi
