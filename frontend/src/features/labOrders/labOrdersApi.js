import { baseApi } from '@/app/store/baseApi'
import { CLINICAL_TAGS } from '@/features/doctor/doctorApi'

const tags = ['LabOrder', ...CLINICAL_TAGS]

export const labOrdersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getLabOrders: build.query({
      query: (params) => ({ url: '/doctor/lab-orders', params }),
      providesTags: ['LabOrder'],
    }),
    getLabOrder: build.query({
      query: (id) => `/doctor/lab-orders/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'LabOrder', id }],
    }),
    createLabOrder: build.mutation({
      query: ({ shareId, ...body }) => ({
        url: `/doctor/shares/${shareId}/lab-orders`,
        method: 'POST',
        body,
      }),
      invalidatesTags: tags,
    }),
    issueLabOrder: build.mutation({
      query: (id) => ({ url: `/doctor/lab-orders/${id}/issue`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    completeLabOrder: build.mutation({
      query: ({ id, ...body }) => ({
        url: `/doctor/lab-orders/${id}/complete`,
        method: 'POST',
        body,
      }),
      invalidatesTags: tags,
    }),
    cancelLabOrder: build.mutation({
      query: (id) => ({ url: `/doctor/lab-orders/${id}/cancel`, method: 'POST' }),
      invalidatesTags: tags,
    }),
  }),
})

export const {
  useGetLabOrdersQuery,
  useGetLabOrderQuery,
  useCreateLabOrderMutation,
  useIssueLabOrderMutation,
  useCompleteLabOrderMutation,
  useCancelLabOrderMutation,
} = labOrdersApi
