import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'DoctorShare', id: 'LIST' }
/** Everything a doctor writes also changes the dashboard and the audit trail. */
export const CLINICAL_TAGS = ['Dashboard', 'Audit']

export const doctorApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDoctorShares: build.query({
      query: () => '/doctor/shares',
      providesTags: [LIST],
    }),
    redeemCode: build.mutation({
      query: (code) => ({ url: '/doctor/redeem', method: 'POST', body: { code } }),
      invalidatesTags: [LIST, 'Dashboard', 'Patients'],
    }),
    identifyPatient: build.query({
      query: (patientId) => `/patients/${encodeURIComponent(patientId)}`,
    }),
    getDoctorShare: build.query({
      query: (shareId) => `/doctor/shares/${shareId}`,
      providesTags: (_r, _e, shareId) => [{ type: 'DoctorShare', id: shareId }],
    }),
    getDoctorDocument: build.query({
      query: ({ shareId, documentId }) => `/doctor/shares/${shareId}/documents/${documentId}`,
      providesTags: (_r, _e, { shareId }) => [{ type: 'DoctorShare', id: shareId }, 'Audit'],
    }),
    getDoctorDashboard: build.query({
      query: () => '/doctor/dashboard?view=summary',
      providesTags: ['Dashboard'],
    }),
    getPatients: build.query({
      query: () => '/doctor/patients',
      providesTags: ['Patients', 'Consultation'],
    }),
    getOverview: build.query({
      query: (shareId) => `/doctor/shares/${shareId}/overview`,
      providesTags: (_r, _e, shareId) => [{ type: 'Overview', id: shareId }, 'Prescription'],
    }),
    getDoctorProfile: build.query({
      query: () => '/doctor/profile',
      providesTags: ['DoctorProfile'],
    }),
    updateDoctorProfile: build.mutation({
      query: (body) => ({ url: '/doctor/profile', method: 'PUT', body }),
      invalidatesTags: ['DoctorProfile', 'Dashboard'],
    }),
    searchMedicines: build.query({
      query: (q) => ({ url: '/doctor/medicines', params: { q } }),
    }),
    reviewMedicine: build.mutation({
      query: ({ shareId, ...body }) => ({
        url: `/doctor/shares/${shareId}/medicine-review`,
        method: 'POST',
        body,
      }),
    }),
    smartMedicineReview: build.mutation({
      query: (body) => ({
        url: '/doctor/ai/medicine-review',
        method: 'POST',
        body,
      }),
    }),
    suggestLabTests: build.mutation({
      query: (body) => ({
        url: '/doctor/ai/lab-test-suggestions',
        method: 'POST',
        body,
      }),
    }),
    getAudit: build.query({
      query: (params) => ({ url: '/doctor/audit', params }),
      providesTags: ['Audit'],
    }),
  }),
})

export const {
  useGetDoctorSharesQuery,
  useRedeemCodeMutation,
  useLazyIdentifyPatientQuery,
  useGetDoctorShareQuery,
  useGetDoctorDocumentQuery,
  useGetDoctorDashboardQuery,
  useGetPatientsQuery,
  useGetOverviewQuery,
  useGetDoctorProfileQuery,
  useUpdateDoctorProfileMutation,
  useGetAuditQuery,
  useSearchMedicinesQuery,
  useReviewMedicineMutation,
  useSmartMedicineReviewMutation,
  useSuggestLabTestsMutation,
} = doctorApi
