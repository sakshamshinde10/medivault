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
    getDoctorShare: build.query({
      query: (shareId) => `/doctor/shares/${shareId}`,
      providesTags: (_r, _e, shareId) => [{ type: 'DoctorShare', id: shareId }],
    }),
    getDoctorDocument: build.query({
      query: ({ shareId, documentId }) => `/doctor/shares/${shareId}/documents/${documentId}`,
      providesTags: (_r, _e, { shareId }) => [{ type: 'DoctorShare', id: shareId }, 'Audit'],
    }),
    getDoctorDashboard: build.query({
      query: () => '/doctor/dashboard',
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
    getAudit: build.query({
      query: (params) => ({ url: '/doctor/audit', params }),
      providesTags: ['Audit'],
    }),
  }),
})

export const {
  useGetDoctorSharesQuery,
  useRedeemCodeMutation,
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
} = doctorApi
