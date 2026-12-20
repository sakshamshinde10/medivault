import { baseApi } from '@/app/store/baseApi'
import { CLINICAL_TAGS } from '@/features/doctor/doctorApi'

const tags = ['Consultation', 'Patients', ...CLINICAL_TAGS]

export const consultationsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getConsultations: build.query({
      query: (params) => ({ url: '/doctor/consultations', params }),
      providesTags: ['Consultation'],
    }),
    getConsultation: build.query({
      query: (id) => `/doctor/consultations/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Consultation', id }],
    }),
    createConsultation: build.mutation({
      query: ({ shareId, patientCode, ...body }) =>
        shareId
          ? { url: `/doctor/shares/${shareId}/consultations`, method: 'POST', body }
          : { url: '/doctor/consultations', method: 'POST', body: { patientCode, ...body } },
      invalidatesTags: tags,
    }),
    updateConsultation: build.mutation({
      query: ({ id, ...body }) => ({ url: `/doctor/consultations/${id}`, method: 'PATCH', body }),
      invalidatesTags: tags,
    }),
    finaliseConsultation: build.mutation({
      query: (id) => ({ url: `/doctor/consultations/${id}/finalise`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    amendConsultation: build.mutation({
      query: ({ id, ...body }) => ({
        url: `/doctor/consultations/${id}/amendments`,
        method: 'POST',
        body,
      }),
      invalidatesTags: tags,
    }),
  }),
})

export const {
  useGetConsultationsQuery,
  useGetConsultationQuery,
  useCreateConsultationMutation,
  useUpdateConsultationMutation,
  useFinaliseConsultationMutation,
  useAmendConsultationMutation,
} = consultationsApi
