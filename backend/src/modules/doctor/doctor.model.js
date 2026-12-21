import mongoose from 'mongoose'
import { fieldEncryptionPlugin } from '../../lib/crypto/fieldEncryption.js'
import { cleanJson, prefixedId } from '../../lib/ids.js'

/*
 * Everything a doctor creates lives in these collections, never in MedicalDocument. Signed
 * prescriptions and finalised consultations are shown to the patient from here with explicit
 * "doctorEntered" provenance; they cannot silently alter patient-uploaded records.
 * `shareId` is optional so a doctor can consult a patient who has no uploaded documents yet.
 */
const base = {
  doctorId: { type: String, required: true, index: true },
  doctorName: { type: String, required: true },
  patientId: { type: String, required: true, index: true },
  patientName: { type: String, required: true },
  patientCode: { type: String, default: null },
  shareId: { type: String, default: null, index: true },
}
const opts = { timestamps: true, toJSON: cleanJson }

const doctorProfileSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('dpf') },
    doctorId: { type: String, required: true, unique: true },
    specialty: { type: String, default: '', maxlength: 80 },
    qualifications: { type: String, default: '', maxlength: 120 },
    clinicName: { type: String, default: '', maxlength: 120 },
    clinicAddress: { type: String, default: '', maxlength: 200 },
    phone: { type: String, default: '', maxlength: 20 },
  },
  opts,
)
export const DoctorProfile = mongoose.model('DoctorProfile', doctorProfileSchema)

const amendmentSchema = new mongoose.Schema(
  {
    id: String,
    text: { type: String, required: true },
    reason: { type: String, required: true },
    at: Date,
  },
  { _id: false },
)

const consultationSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('cns') },
    ...base,
    status: { type: String, enum: ['draft', 'finalised'], default: 'draft' },
    visitDate: { type: String, required: true }, // YYYY-MM-DD
    complaint: { type: String, default: '' },
    symptoms: { type: String, default: '' },
    symptomDuration: { type: String, default: '' },
    medicalHistory: { type: String, default: '' },
    knownAllergies: { type: String, default: '' },
    currentMedications: { type: String, default: '' },
    observations: { type: String, default: '' },
    examinationNotes: { type: String, default: '' },
    diagnosis: { type: String, default: '' },
    assessment: { type: String, default: '' },
    plan: { type: String, default: '' },
    followUpDate: { type: String, default: '' },
    additionalNotes: { type: String, default: '' },
    referencedDocumentIds: { type: [String], default: [] },
    finalisedAt: { type: Date, default: null },
    // Finalised notes never change. Corrections are appended here and shown beside the original.
    amendments: { type: [amendmentSchema], default: [] },
  },
  opts,
)
consultationSchema.index({ patientId: 1, status: 1 })
consultationSchema.index({ doctorId: 1, visitDate: -1, createdAt: -1 })
consultationSchema.index({ patientId: 1, status: 1, visitDate: -1, finalisedAt: -1 })
consultationSchema.plugin(fieldEncryptionPlugin, {
  fields: [
    'complaint',
    'symptoms',
    'symptomDuration',
    'medicalHistory',
    'knownAllergies',
    'currentMedications',
    'observations',
    'examinationNotes',
    'diagnosis',
    'assessment',
    'plan',
    'additionalNotes',
    'amendments[].text',
    'amendments[].reason',
  ],
})
export const Consultation = mongoose.model('Consultation', consultationSchema)

const medicineSchema = new mongoose.Schema(
  {
    id: String,
    name: { type: String, required: true },
    genericName: { type: String, default: '' },
    brandName: { type: String, default: '' },
    strength: { type: String, default: '' },
    form: { type: String, default: '' },
    dose: { type: String, default: '' },
    route: { type: String, default: '' },
    frequency: { type: String, default: '' },
    duration: { type: String, default: '' },
    quantity: { type: String, default: '' },
    instructions: { type: String, default: '' },
  },
  { _id: false },
)

const labTestItemSchema = new mongoose.Schema(
  {
    id: String,
    testName: { type: String, required: true },
    category: { type: String, default: '' },
    reason: { type: String, default: '' },
    clinicalIndication: { type: String, default: '' },
    instructions: { type: String, default: '' },
    fastingRequired: { type: Boolean, default: false },
    priority: { type: String, enum: ['routine', 'urgent'], default: 'routine' },
  },
  { _id: false },
)

const prescriptionSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('rx') },
    ...base,
    number: { type: String, required: true },
    version: { type: Number, default: 1 },
    registrationNumber: { type: String, default: '' },
    patientAge: { type: Number, default: null },
    patientGender: { type: String, default: null },
    consultationId: { type: String, default: null },
    status: {
      type: String,
      enum: ['draft', 'finalised', 'signed', 'cancelled', 'superseded'],
      default: 'draft',
    },
    diagnosis: { type: String, default: '' },
    medicines: { type: [medicineSchema], default: [] },
    laboratoryTests: { type: [labTestItemSchema], default: [] },
    advice: { type: String, default: '' },
    followUpDate: { type: String, default: '' },
    finalisedAt: { type: Date, default: null },
    signedAt: { type: Date, default: null },
    signedBy: { type: String, default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, default: null },
    supersedesId: { type: String, default: null },
    supersededById: { type: String, default: null },
  },
  opts,
)
prescriptionSchema.index({ patientId: 1, status: 1 })
prescriptionSchema.index({ doctorId: 1, status: 1 })
prescriptionSchema.index({ patientId: 1, status: 1, signedAt: -1 })
prescriptionSchema.plugin(fieldEncryptionPlugin, {
  fields: [
    'diagnosis',
    'advice',
    'medicines[].name',
    'medicines[].genericName',
    'medicines[].brandName',
    'medicines[].strength',
    'medicines[].form',
    'medicines[].dose',
    'medicines[].route',
    'medicines[].frequency',
    'medicines[].duration',
    'medicines[].quantity',
    'medicines[].instructions',
    'laboratoryTests[].testName',
    'laboratoryTests[].category',
    'laboratoryTests[].reason',
    'laboratoryTests[].clinicalIndication',
    'laboratoryTests[].instructions',
  ],
})
export const Prescription = mongoose.model('Prescription', prescriptionSchema)

const testSchema = new mongoose.Schema(
  { id: String, name: { type: String, required: true }, note: { type: String, default: '' } },
  { _id: false },
)
const resultSchema = new mongoose.Schema(
  {
    key: String,
    value: String,
    unit: String,
    reference: String,
    verified: Boolean,
    date: String,
  },
  { _id: false },
)

const labOrderSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('lab') },
    ...base,
    number: { type: String, required: true },
    consultationId: { type: String, default: null },
    status: { type: String, enum: ['draft', 'issued', 'completed', 'cancelled'], default: 'draft' },
    urgency: { type: String, enum: ['routine', 'urgent'], default: 'routine' },
    tests: { type: [testSchema], default: [] },
    clinicalNote: { type: String, default: '' },
    issuedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    resultDocumentId: { type: String, default: null },
    resultDocumentTitle: { type: String, default: null },
    results: { type: [resultSchema], default: [] },
  },
  opts,
)
export const LabOrder = mongoose.model('LabOrder', labOrderSchema)

const followUpSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('fu') },
    ...base,
    consultationId: { type: String, default: null },
    dueDate: { type: String, required: true }, // YYYY-MM-DD
    reason: { type: String, required: true },
    status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
    completedAt: { type: Date, default: null },
  },
  opts,
)
export const FollowUp = mongoose.model('FollowUp', followUpSchema)

const clinicalDocSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('cdoc') },
    ...base,
    number: { type: String, required: true },
    kind: { type: String, enum: ['certificate', 'referral', 'instructions'], required: true },
    title: { type: String, required: true },
    recipient: { type: String, default: '' },
    body: { type: String, required: true },
    status: { type: String, enum: ['draft', 'finalised', 'signed', 'cancelled'], default: 'draft' },
    finalisedAt: { type: Date, default: null },
    signedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  opts,
)
export const ClinicalDocument = mongoose.model('ClinicalDocument', clinicalDocSchema)

export const AUDIT_TYPES = [
  'recordOpened',
  'documentAccessed',
  'consultationCreated',
  'consultationFinalised',
  'consultationAmended',
  'prescriptionDrafted',
  'prescriptionFinalised',
  'prescriptionSigned',
  'prescriptionCancelled',
  'prescriptionSuperseded',
  'labOrderDrafted',
  'labOrderIssued',
  'labOrderCompleted',
  'labOrderCancelled',
  'followUpCreated',
  'followUpCompleted',
  'followUpCancelled',
  'documentGenerated',
]

const auditSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('aud') },
    doctorId: { type: String, required: true, index: true },
    patientId: { type: String, required: true },
    patientName: { type: String, default: '' },
    shareId: { type: String, default: null },
    type: { type: String, enum: AUDIT_TYPES, required: true },
    refId: { type: String, default: null },
    label: { type: String, default: null },
    at: { type: Date, default: Date.now },
  },
  { toJSON: cleanJson },
)
auditSchema.index({ doctorId: 1, at: -1 })
export const DoctorAudit = mongoose.model('DoctorAudit', auditSchema)

/** Appends to the doctor's audit trail. Append-only: nothing in the app updates or deletes. */
export const recordAudit = (
  doctorId,
  target,
  type,
  { label = null, refId = null, at = new Date() } = {},
) =>
  DoctorAudit.create({
    doctorId,
    patientId: target.patientId,
    patientName: target.patientName,
    shareId: target._id ?? target.shareId ?? null,
    type,
    label,
    refId,
    at,
  })
