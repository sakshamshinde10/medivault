import { baseApi } from '@/app/store/baseApi'

export const viewingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    doctorQr: build.mutation({
      query: ({ id, cancel }) => ({
        url: !id ? '/doctor/qr' : `/doctor/qr/${id}${cancel ? '' : '/poll'}`,
        method: cancel ? 'DELETE' : 'POST',
        timeout: 10000,
      }),
    }),
    openSession: build.mutation({
      query: ({ code, method }) => ({
        url: '/doctor/sessions',
        method: 'POST',
        body: { code, method },
      }),
      invalidatesTags: ['DoctorShare', 'Dashboard', 'Patients'],
    }),
    closeSession: build.mutation({
      query: (target) => ({
        url: `/doctor/sessions/${target.id ?? target}/close`,
        method: 'POST',
        headers: target.token ? { 'X-Viewing-Session': target.token } : undefined,
        timeout: 8000,
        keepalive: true,
      }),
    }),
    getSessionStatus: build.query({
      query: (sessionId) => `/doctor/sessions/${sessionId}`,
    }),
  }),
})

export const {
  useDoctorQrMutation,
  useOpenSessionMutation,
  useCloseSessionMutation,
  useGetSessionStatusQuery,
} = viewingApi
