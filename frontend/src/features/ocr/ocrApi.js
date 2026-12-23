import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'Document', id: 'LIST' }
const one = (id) => ({ type: 'Document', id })

export const ocrApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getOcr: build.query({
      query: (documentId) => `/documents/${documentId}/ocr`,
      providesTags: (_r, _e, documentId) => [one(documentId)],
    }),
    checkQuality: build.mutation({
      query: (body) => ({
        url: '/documents/prescriptions/quality',
        method: 'POST',
        body,
        timeout: 60_000,
      }),
    }),
    scanPrescription: build.mutation({
      query: (body) => ({
        url: '/documents/prescriptions',
        method: 'POST',
        body,
        timeout: 60_000,
      }),
      invalidatesTags: [LIST],
    }),
    startOcr: build.mutation({
      query: ({ documentId, ...body }) => ({
        url: `/documents/${documentId}/ocr`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_r, _e, { documentId }) => [one(documentId), LIST],
    }),
    cancelOcr: build.mutation({
      query: (documentId) => ({ url: `/documents/${documentId}/ocr`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, documentId) => [one(documentId), LIST],
    }),
    rereadLine: build.mutation({
      query: ({ documentId, medicineId }) => ({
        url: `/documents/${documentId}/ocr/regions`,
        method: 'POST',
        body: { medicineId },
      }),
      invalidatesTags: (_r, _e, { documentId }) => [one(documentId)],
    }),
    saveOcrReview: build.mutation({
      query: ({ documentId, ...body }) => ({
        url: `/documents/${documentId}/ocr/review`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_r, _e, { documentId }) => [
        one(documentId),
        LIST,
        'Timeline',
        'Flag',
        'LabTrend',
        'Dashboard',
      ],
    }),
  }),
})

export const {
  useGetOcrQuery,
  useCheckQualityMutation,
  useScanPrescriptionMutation,
  useStartOcrMutation,
  useCancelOcrMutation,
  useRereadLineMutation,
  useSaveOcrReviewMutation,
} = ocrApi
