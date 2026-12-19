import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'Share', id: 'LIST' }

export const sharingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getShares: build.query({
      query: () => '/shares',
      providesTags: [LIST],
    }),
    createShare: build.mutation({
      query: (body) => ({ url: '/shares', method: 'POST', body }),
      invalidatesTags: [LIST, 'AccessLog'],
    }),
    revokeShare: build.mutation({
      query: (shareId) => ({ url: `/shares/${shareId}/revoke`, method: 'POST' }),
      // The doctor's views of this share must refresh too, so they show it as revoked.
      invalidatesTags: [LIST, 'AccessLog', 'DoctorShare'],
    }),
    getAccessLog: build.query({
      query: () => '/access-log',
      providesTags: ['AccessLog'],
    }),
  }),
})

export const {
  useGetSharesQuery,
  useCreateShareMutation,
  useRevokeShareMutation,
  useGetAccessLogQuery,
} = sharingApi
