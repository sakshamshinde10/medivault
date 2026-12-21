import { baseApi } from '@/app/store/baseApi'
import { CLINICAL_TAGS } from '@/features/doctor/doctorApi'

const tags = ['Prescription', 'PatientRx', ...CLINICAL_TAGS]

export const prescriptionsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getPrescriptions: build.query({
      query: (params) => ({ url: '/doctor/prescriptions', params }),
      providesTags: ['Prescription'],
    }),
    getPrescription: build.query({
      query: (id) => `/doctor/prescriptions/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Prescription', id }],
    }),
    createPrescription: build.mutation({
      query: ({ shareId, patientCode, ...body }) =>
        shareId
          ? { url: `/doctor/shares/${shareId}/prescriptions`, method: 'POST', body }
          : { url: '/doctor/prescriptions', method: 'POST', body: { patientCode, ...body } },
      invalidatesTags: tags,
    }),
    updatePrescription: build.mutation({
      query: ({ id, ...body }) => ({ url: `/doctor/prescriptions/${id}`, method: 'PATCH', body }),
      invalidatesTags: tags,
    }),
    finalisePrescription: build.mutation({
      query: (id) => ({ url: `/doctor/prescriptions/${id}/finalise`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    signPrescription: build.mutation({
      query: (id) => ({ url: `/doctor/prescriptions/${id}/sign`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    cancelPrescription: build.mutation({
      query: ({ id, ...body }) => ({
        url: `/doctor/prescriptions/${id}/cancel`,
        method: 'POST',
        body,
      }),
      invalidatesTags: tags,
    }),
    revisePrescription: build.mutation({
      query: (id) => ({ url: `/doctor/prescriptions/${id}/revise`, method: 'POST' }),
      invalidatesTags: tags,
    }),
    // Patient-side synchronised records (signed/finalised doctor entries only).
    getPatientPrescriptions: build.query({
      query: () => '/patient/prescriptions',
      providesTags: ['PatientRx'],
    }),
    getPatientConsultations: build.query({
      query: (view) => ({ url: '/patient/consultations', params: view ? { view } : undefined }),
      providesTags: ['PatientRx'],
    }),
    getPatientLabTests: build.query({
      query: (view) => ({ url: '/patient/laboratory-tests', params: view ? { view } : undefined }),
      providesTags: ['PatientRx'],
    }),
    getPatientNotifications: build.query({
      query: () => '/patient/notifications',
      providesTags: ['PatientRx'],
    }),
  }),
})

export const {
  useGetPrescriptionsQuery,
  useGetPrescriptionQuery,
  useCreatePrescriptionMutation,
  useUpdatePrescriptionMutation,
  useFinalisePrescriptionMutation,
  useSignPrescriptionMutation,
  useCancelPrescriptionMutation,
  useRevisePrescriptionMutation,
  useGetPatientPrescriptionsQuery,
  useGetPatientConsultationsQuery,
  useGetPatientLabTestsQuery,
  useGetPatientNotificationsQuery,
} = prescriptionsApi
