export const ROLES = Object.freeze({ PATIENT: 'patient', DOCTOR: 'doctor' })

export const LANGUAGES = Object.freeze([
  { code: 'en', label: 'English', nativeLabel: 'English', locale: 'en-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', locale: 'hi-IN' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', locale: 'mr-IN' },
])

export const DEFAULT_LANGUAGE = 'en'

export const DOCUMENT_STATUS = Object.freeze({
  UPLOADED: 'uploaded',
  PROCESSING: 'processing',
  NEEDS_REVIEW: 'needs_review',
  APPROVED: 'approved',
  FAILED: 'failed',
})

export const DOCUMENT_TYPES = Object.freeze({
  PRESCRIPTION: 'prescription',
  LAB_REPORT: 'lab_report',
  BLOOD_REPORT: 'blood_report',
  DISCHARGE_SUMMARY: 'discharge_summary',
  MEDICAL_CERTIFICATE: 'medical_certificate',
  OTHER: 'other',
})

export const VERIFICATION = Object.freeze({
  EXTRACTED: 'extracted',
  CONFIRMED: 'patient_confirmed',
  EDITED: 'patient_edited',
  REJECTED: 'rejected',
})

export const SHARE_STATUS = Object.freeze({
  ACTIVE: 'active',
  EXPIRED: 'expired',
  REVOKED: 'revoked',
})

export const UPLOAD_LIMITS = Object.freeze({
  maxBytes: 15 * 1024 * 1024,
  acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
})

export const STORAGE_KEYS = Object.freeze({
  language: 'mv:language',
  auth: 'mv:auth',
  simulateErrors: 'mv:simulate-errors',
})
