import { baseApi } from '@/app/store/baseApi'
import { CLINICAL_TAGS } from '@/features/doctor/doctorApi'

const tags = ['ClinicalDoc', ...CLINICAL_TAGS]

export const clinicalDocsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getClinicalDocs: build.query({
      query: (params) => ({ url: '/doctor/clinical-documents', params }),
      providesTags: ['ClinicalDoc'],
    }),
    createClinicalDoc: build.mutation({
      query: ({ shareId, ...body }) => ({
        url: `/doctor/shares/${shareId}/clinical-documents`,
        method: 'POST',
        body,
      }),
      invalidatesTags: tags,
    }),
    updateClinicalDoc: build.mutation({
      query: ({ id, ...body }) => ({
        url: `/doctor/clinical-documents/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: tags,
    }),
    finaliseClinicalDoc: build.mutation({
      query: (id) => ({ url: `/doctor/clinical-documents/${id}/finalise`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    signClinicalDoc: build.mutation({
      query: (id) => ({ url: `/doctor/clinical-documents/${id}/sign`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    cancelClinicalDoc: build.mutation({
      query: (id) => ({ url: `/doctor/clinical-documents/${id}/cancel`, method: 'POST' }),
      invalidatesTags: tags,
    }),
  }),
})

export const {
  useGetClinicalDocsQuery,
  useCreateClinicalDocMutation,
  useUpdateClinicalDocMutation,
  useFinaliseClinicalDocMutation,
  useSignClinicalDocMutation,
  useCancelClinicalDocMutation,
} = clinicalDocsApi
