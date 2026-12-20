import { baseApi } from '@/app/store/baseApi'

export const viewingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    openSession: build.mutation({
      query: ({ code, method }) => ({
        url: '/doctor/sessions',
        method: 'POST',
        body: { code, method },
      }),
      invalidatesTags: ['DoctorShare', 'Dashboard', 'Patients'],
    }),
    closeSession: build.mutation({
      query: (sessionId) => ({ url: `/doctor/sessions/${sessionId}/close`, method: 'POST' }),
    }),
    sessionActivity: build.mutation({
      query: (sessionId) => ({ url: `/doctor/sessions/${sessionId}/activity`, method: 'POST' }),
    }),
    getSessionStatus: build.query({
      query: (sessionId) => `/doctor/sessions/${sessionId}`,
    }),
  }),
})

export const {
  useOpenSessionMutation,
  useCloseSessionMutation,
  useSessionActivityMutation,
  useGetSessionStatusQuery,
} = viewingApi
