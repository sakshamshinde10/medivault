import { baseApi } from '@/app/store/baseApi'

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    login: build.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    enrollPhone: build.mutation({
      query: (body) => ({ url: '/auth/enroll-phone', method: 'POST', body }),
    }),
    register: build.mutation({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
    }),
    me: build.query({
      query: () => '/auth/me',
      providesTags: ['Profile'],
    }),
  }),
})

export const { useLoginMutation, useEnrollPhoneMutation, useRegisterMutation, useMeQuery } = authApi
