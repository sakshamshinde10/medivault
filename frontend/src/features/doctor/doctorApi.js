import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'DoctorShare', id: 'LIST' }

export const doctorApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDoctorShares: build.query({
      query: () => '/doctor/shares',
      providesTags: [LIST],
    }),
    redeemCode: build.mutation({
      query: (code) => ({ url: '/doctor/redeem', method: 'POST', body: { code } }),
      invalidatesTags: [LIST],
    }),
    getDoctorShare: build.query({
      query: (shareId) => `/doctor/shares/${shareId}`,
      providesTags: (_r, _e, shareId) => [{ type: 'DoctorShare', id: shareId }],
    }),
    getDoctorDocument: build.query({
      query: ({ shareId, documentId }) => `/doctor/shares/${shareId}/documents/${documentId}`,
      providesTags: (_r, _e, { shareId }) => [{ type: 'DoctorShare', id: shareId }],
    }),
  }),
})

export const {
  useGetDoctorSharesQuery,
  useRedeemCodeMutation,
  useGetDoctorShareQuery,
  useGetDoctorDocumentQuery,
} = doctorApi
