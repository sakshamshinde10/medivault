import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'Share', id: 'LIST' }

export const sharingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getShares: build.query({
      query: () => '/shares',
      providesTags: [LIST],
    }),
    verifyQr: build.mutation({
      query: (token) => ({ url: '/qr/verify', method: 'POST', body: { token }, timeout: 10000 }),
    }),
    declineQr: build.mutation({
      query: (token) => ({ url: '/qr/decline', method: 'POST', body: { token }, timeout: 10000 }),
    }),
    createShare: build.mutation({
      query: (body) => ({ url: body.token ? '/qr/approve' : '/shares', method: 'POST', body }),
      invalidatesTags: [LIST, 'AccessLog', 'Dashboard'],
    }),
    revokeShare: build.mutation({
      query: (shareId) => ({ url: `/shares/${shareId}/revoke`, method: 'POST' }),
      // The doctor's views of this share must refresh too, so they show it as revoked.
      invalidatesTags: [LIST, 'AccessLog', 'DoctorShare', 'Dashboard'],
    }),
    reactivateShare: build.mutation({
      query: (shareId) => ({ url: `/shares/${shareId}/reactivate`, method: 'POST' }),
      invalidatesTags: [LIST, 'AccessLog', 'Dashboard'],
    }),
    getAccessLog: build.query({
      query: () => '/access-log',
      providesTags: ['AccessLog'],
    }),
  }),
})

export const {
  useGetSharesQuery,
  useVerifyQrMutation,
  useDeclineQrMutation,
  useCreateShareMutation,
  useRevokeShareMutation,
  useReactivateShareMutation,
  useGetAccessLogQuery,
} = sharingApi
