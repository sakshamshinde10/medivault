import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'Document', id: 'LIST' }

export const healthApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDashboard: build.query({
      query: () => '/patient/dashboard',
      providesTags: [LIST, 'Flag', 'LabTrend'],
    }),

    getTimeline: build.query({
      query: () => '/patient/timeline',
      providesTags: [LIST, 'Flag', 'Timeline'],
    }),

    getLabs: build.query({
      query: () => '/patient/labs',
      providesTags: [LIST, 'LabTrend'],
    }),

    getPassport: build.query({
      query: () => '/patient/passport',
      providesTags: [LIST, 'Flag', 'LabTrend'],
    }),

    // Resolve, dismiss or reopen a flagged conflict. The note is kept with the flag.
    updateConflict: build.mutation({
      query: ({ conflictId, ...body }) => ({
        url: `/conflicts/${conflictId}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: (result) => [
        'Flag',
        LIST,
        ...(result?.sides ?? []).map((s) => ({ type: 'Document', id: s.documentId })),
      ],
    }),
  }),
})

export const {
  useGetDashboardQuery,
  useGetTimelineQuery,
  useGetLabsQuery,
  useGetPassportQuery,
  useUpdateConflictMutation,
} = healthApi
