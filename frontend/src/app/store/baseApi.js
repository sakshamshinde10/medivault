import { createApi } from '@reduxjs/toolkit/query/react'
import { baseQuery } from './baseQuery'

/**
 * Single RTK Query API. Each feature injects its own endpoints:
 *   features/auth/authApi.js, documents/documentsApi.js, health/healthApi.js,
 *   chat/chatApi.js, sharing/sharingApi.js, doctor/doctorApi.js
 */
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: [
    'Profile',
    'Document',
    'Record',
    'Timeline',
    'Flag',
    'LabTrend',
    'ChatSession',
    'Share',
    'AccessLog',
    'DoctorShare',
    'Dashboard',
    'Overview',
    'Consultation',
    'Prescription',
    'LabOrder',
    'FollowUp',
    'ClinicalDoc',
    'Audit',
    'DoctorProfile',
    'PatientRx',
    'Patients',
  ],
  endpoints: (build) => ({
    ping: build.query({ query: () => '/system/ping' }),
  }),
})

export const { usePingQuery } = baseApi
