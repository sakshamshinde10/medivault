import mongoose from 'mongoose'
import { cleanJson, prefixedId } from '../../lib/ids.js'

/*
 * Everything a doctor creates lives in these collections, never in MedicalDocument. A signed
 * prescription is shown to the patient from here; it cannot change a patient-uploaded record.
 * Every record carries doctorId (who wrote it), patientId and shareId (the permission it was
 * written under).
 */
const base = {
  doctorId: { type: String, required: true, index: true },
  doctorName: { type: String, required: true },
  patientId: { type: String, required: true, index: true },
  patientName: { type: String, required: true },
  shareId: { type: String, required: true, index: true },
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
    observations: { type: String, default: '' },
    assessment: { type: String, default: '' },
    plan: { type: String, default: '' },
    referencedDocumentIds: { type: [String], default: [] },
    finalisedAt: { type: Date, default: null },
    // Finalised notes never change. Corrections are appended here and shown beside the original.
    amendments: { type: [amendmentSchema], default: [] },
  },
  opts,
)
export const Consultation = mongoose.model('Consultation', consultationSchema)

const medicineSchema = new mongoose.Schema(
  {
    id: String,
    name: { type: String, required: true },
    strength: { type: String, default: '' },
    form: { type: String, default: '' },
    dose: { type: String, default: '' },
    frequency: { type: String, default: '' },
    duration: { type: String, default: '' },
    instructions: { type: String, default: '' },
  },
  { _id: false },
)

const prescriptionSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('rx') },
    ...base,
    number: { type: String, required: true },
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
    advice: { type: String, default: '' },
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
    // Results are copied from a report the patient really uploaded and shared, never typed in.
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
    shareId: { type: String, required: true },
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
  share,
  type,
  { label = null, refId = null, at = new Date() } = {},
) =>
  DoctorAudit.create({
    doctorId,
    patientId: share.patientId,
    patientName: share.patientName,
    shareId: share._id,
    type,
    label,
    refId,
    at,
  })
