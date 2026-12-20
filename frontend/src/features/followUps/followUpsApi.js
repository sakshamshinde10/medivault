import { baseApi } from '@/app/store/baseApi'
import { CLINICAL_TAGS } from '@/features/doctor/doctorApi'

const tags = ['FollowUp', ...CLINICAL_TAGS]

export const followUpsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getFollowUps: build.query({
      query: (params) => ({ url: '/doctor/follow-ups', params }),
      providesTags: ['FollowUp'],
    }),
    createFollowUp: build.mutation({
      query: ({ shareId, ...body }) => ({
        url: `/doctor/shares/${shareId}/follow-ups`,
        method: 'POST',
        body,
      }),
      invalidatesTags: tags,
    }),
    completeFollowUp: build.mutation({
      query: (id) => ({ url: `/doctor/follow-ups/${id}/complete`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    cancelFollowUp: build.mutation({
      query: (id) => ({ url: `/doctor/follow-ups/${id}/cancel`, method: 'POST' }),
      invalidatesTags: tags,
    }),
  }),
})

export const {
  useGetFollowUpsQuery,
  useCreateFollowUpMutation,
  useCompleteFollowUpMutation,
  useCancelFollowUpMutation,
} = followUpsApi
