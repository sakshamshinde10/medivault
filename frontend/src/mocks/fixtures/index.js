import { demoStory } from './demoStory'
import { seedClinic } from './clinic'
import { seedDocuments } from './documents'

/*
 * In-memory mock database. Shapes match the planned backend model so the Express API can replace
 * these fixtures without UI changes. Only the demo patient has records; every other account
 * starts empty, which exercises the empty states. A page reload resets the demo.
 */
export const DEMO_PATIENT_ID = 'usr_patient_demo'

const seedConflicts = () => [
  {
    id: 'cf_metformin_dose',
    kind: 'medicationDose',
    subject: demoStory.medication.name,
    status: 'open', // open | resolved | dismissed
    choice: null, // documentId of the value the patient says is current, or 'neither'
    note: null,
    sides: [
      {
        documentId: 'doc_rx_jan',
        date: demoStory.medication.prescription.date,
        value: demoStory.medication.prescription.dose,
      },
      {
        documentId: 'doc_discharge_mar',
        date: demoStory.medication.discharge.date,
        value: demoStory.medication.discharge.dose,
      },
    ],
  },
]

const HOUR = 3_600_000
const ago = (hours) => new Date(Date.now() - hours * HOUR).toISOString()

// Earlier sharing history, so the logs and the doctor's expired and revoked states have content.
const seedShares = () => [
  {
    id: 'shr_seed_expired',
    code: 'MV-OLD2-EXPR',
    patientName: 'Asha Patil',
    documentIds: ['doc_cbc_jan', 'doc_rx_jan'],
    includeTimeline: false,
    createdAt: ago(72),
    expiresAt: ago(48),
    revokedAt: null,
  },
  {
    id: 'shr_seed_revoked',
    code: 'MV-REVK-0001',
    patientName: 'Asha Patil',
    documentIds: ['doc_discharge_mar'],
    includeTimeline: true,
    createdAt: ago(30),
    expiresAt: ago(-90),
    revokedAt: ago(20),
  },
]

const seedAccessLog = () => [
  { id: 'lg_1', shareId: 'shr_seed_expired', type: 'created', actor: 'patient', at: ago(72) },
  {
    id: 'lg_2',
    shareId: 'shr_seed_expired',
    type: 'redeemed',
    actor: 'Dr. Rohan Kulkarni',
    at: ago(71),
  },
  {
    id: 'lg_3',
    shareId: 'shr_seed_expired',
    type: 'opened',
    actor: 'Dr. Rohan Kulkarni',
    at: ago(70.5),
  },
  { id: 'lg_4', shareId: 'shr_seed_revoked', type: 'created', actor: 'patient', at: ago(30) },
  { id: 'lg_5', shareId: 'shr_seed_revoked', type: 'revoked', actor: 'patient', at: ago(20) },
]

const seedProfile = () => ({
  fullName: 'Asha Patil',
  dateOfBirth: '1984-06-14',
  gender: 'female',
  bloodGroup: 'B+',
  contactPhone: '9000054321',
  heightCm: 158,
  weightKg: 62,
  address: '12 Example Lane, Shivajinagar',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411005',
  conditions: ['Type 2 diabetes mellitus'],
  allergies: ['Penicillin - rash'],
  medications: ['Metformin'],
  surgeries: [],
  hospitalisations: ['Discharge, March 2026'],
  emergencyName: 'Meera Patil',
  emergencyRelationship: 'sibling',
  emergencyPhone: '9000012345',
  preferredLanguage: 'en',
  accessibility: [],
  completedAt: '2026-01-10T09:00:00.000Z',
  updatedAt: '2026-01-10T09:00:00.000Z',
})

const clinic = seedClinic()

export const db = {
  consultations: clinic.consultations,
  prescriptions: clinic.prescriptions,
  labOrders: clinic.labOrders,
  followUps: clinic.followUps,
  clinicalDocs: clinic.clinicalDocs,
  doctorAudit: clinic.audit,
  doctorProfiles: {},
  profilesByPatient: { [DEMO_PATIENT_ID]: seedProfile() },
  sharesByPatient: { [DEMO_PATIENT_ID]: seedShares() },
  accessLogByPatient: { [DEMO_PATIENT_ID]: seedAccessLog() },
  // doctorId -> share ids the doctor has redeemed
  viewSessions: [],
  grantsByDoctor: { usr_doctor_demo: ['shr_seed_expired', 'shr_seed_revoked'] },
  documentsByPatient: { [DEMO_PATIENT_ID]: seedDocuments() },
  conflictsByPatient: { [DEMO_PATIENT_ID]: seedConflicts() },
  allergiesByPatient: {
    [DEMO_PATIENT_ID]: [
      { id: 'al_0_penicillin', substance: 'Penicillin', reaction: 'rash', source: 'patient' },
    ],
  },
  hemoglobinByPatient: { [DEMO_PATIENT_ID]: demoStory.hemoglobin },
  flagsByPatient: {
    [DEMO_PATIENT_ID]: { conflicts: 1, gaps: demoStory.gaps },
  },
}
