import mongoose from 'mongoose'
import { fieldEncryptionPlugin } from '../../lib/crypto/fieldEncryption.js'
import { cleanJson, prefixedId } from '../../lib/ids.js'

const fieldSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    key: { type: String, required: true },
    value: { type: String, default: null },
    original: { type: String, default: null }, // what the AI read; never changes
    unit: { type: String, default: null },
    reference: { type: String, default: null },
    confidence: { type: Number, default: 0 },
    line: { type: Number, default: -1 },
    state: { type: String, enum: ['extracted', 'confirmed', 'edited', 'rejected'], required: true },
  },
  { _id: false },
)

const documentSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('doc') },
    patientId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: ['processing', 'needsReview', 'confirmed', 'conflict', 'failed'],
      default: 'processing',
    },
    failureCode: { type: String, default: null },
    conflictOpen: { type: Boolean, default: false }, // set by the health service
    title: { type: String, default: null },
    type: { type: String, default: null },
    facility: { type: String, default: null },
    date: { type: String, default: null }, // YYYY-MM-DD of the document itself
    language: { type: String, default: null },
    // The uploaded file. The key is server-generated; the name is only for display.
    fileKey: { type: String, required: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    sha256: { type: String, required: true },
    // Transcription of the original, kept beside the interpretation.
    sourceText: { type: [String], default: [] },
    medicalRelevance: { type: String, enum: ['medical', 'partial'] },
    medicalReviewRequired: { type: Boolean, default: false },
    sourcePages: { type: [Number], default: [] },
    fields: { type: [fieldSchema], default: [] },
    warnings: { type: [String], default: [] },
    model: { type: String, default: null },
    // Prescription scan. 'ocr' documents are processed by the durable OCR job queue.
    pipeline: { type: String, enum: ['standard', 'ocr'], default: 'standard' },
    documentClass: { type: String, default: null },
    classOverride: { type: String, default: null }, // the patient's correction of the AI's class
    rotation: { type: Number, default: 0 }, // applied when reading; the original is not altered
    ocrData: { type: String, default: null }, // encrypted JSON: readings, positions, review
    processedAt: { type: Date, default: null },
    // Soft deletion keeps retention/audit metadata while immediately hiding the document.
    deletedAt: { type: Date, default: null, index: true },
    deletedBy: { type: String, default: null },
    originalSha256: { type: String, default: null },
  },
  { timestamps: true, toJSON: cleanJson },
)

// A patient cannot store the exact same active file twice.
documentSchema.index({ patientId: 1, sha256: 1 }, { unique: true })
documentSchema.index({ patientId: 1, date: -1 })
documentSchema.index({ patientId: 1, deletedAt: 1, createdAt: -1, _id: -1 })

// Transparent AES-256-GCM envelope encryption for confidential medical fields.
documentSchema.plugin(fieldEncryptionPlugin, {
  fields: [
    'facility',
    'sourceText[]',
    'fields[].value',
    'fields[].original',
    'fields[].unit',
    'fields[].reference',
    'ocrData',
  ],
})

export const MedicalDocument = mongoose.model('MedicalDocument', documentSchema)

/** Append-only audit log for patient document lifecycle events (upload, deletion, restore). */
const documentAuditSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('daud') },
    patientId: { type: String, required: true, index: true },
    documentId: { type: String, required: true },
    action: { type: String, enum: ['uploaded', 'deleted'], required: true },
    title: { type: String, default: null },
    sha256: { type: String, default: null },
    at: { type: Date, default: Date.now },
  },
  { toJSON: cleanJson },
)
documentAuditSchema.index({ patientId: 1, at: -1 })
export const DocumentAudit =
  mongoose.models.DocumentAudit ?? mongoose.model('DocumentAudit', documentAuditSchema)

/** Fields the patient sees. Storage details and the AI model name stay on the server. */
export const documentJson = (doc) => ({
  id: doc._id,
  title: doc.title ?? doc.fileName ?? null,
  type: doc.type,
  facility: doc.facility,
  date: doc.date ?? doc.createdAt.toISOString().slice(0, 10),
  status: doc.status,
  temporary: doc.temporary === true,
  processingStage: doc.processingStage ?? null,
  medicalRelevance: doc.medicalRelevance ?? null,
  medicalReviewRequired: doc.medicalReviewRequired === true,
  pipeline: doc.pipeline ?? 'standard',
  documentClass: doc.documentClass ?? null,
  failureCode: doc.failureCode,
  fileName: doc.fileName,
  mimeType: doc.mimeType,
  size: doc.size,
  language: doc.language,
  sourceText: doc.status === 'processing' || doc.status === 'failed' ? null : doc.sourceText,
  warnings: doc.warnings,
  sourcePages: doc.sourcePages ?? [],
  fields: doc.fields.map((f) => ({
    id: f.id,
    key: f.key,
    value: f.value,
    original: f.original,
    unit: f.unit,
    reference: f.reference,
    confidence: f.confidence,
    state: f.state,
    line: f.line,
  })),
})

// A value the patient has not confirmed yet. A value that was not found cannot be confirmed.
const isPending = (f) => f.state === 'extracted' && f.value != null

export const documentSummary = (doc) => ({
  id: doc._id,
  title: doc.title ?? doc.fileName,
  type: doc.type,
  facility: doc.facility,
  date: doc.date ?? doc.createdAt.toISOString().slice(0, 10),
  status: doc.status,
  temporary: doc.temporary === true,
  processingStage: doc.processingStage ?? null,
  fieldCount: doc.fields.length,
  failureCode: doc.failureCode ?? null,
  reviewedCount: doc.fields.filter((f) => f.state !== 'extracted').length,
  pendingCount: doc.fields.filter(isPending).length,
  fileName: doc.fileName,
  mimeType: doc.mimeType,
  size: doc.size,
})

/** Derives the status from the fields. Conflicts are set by the timeline (a later step). */
export const deriveStatus = (doc) => {
  if (['processing', 'failed'].includes(doc.status)) return doc.status
  if (doc.conflictOpen) return 'conflict'
  return doc.medicalReviewRequired || doc.fields.some(isPending) ? 'needsReview' : 'confirmed'
}
