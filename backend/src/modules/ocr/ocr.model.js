import mongoose from 'mongoose'
import { prefixedId } from '../../lib/ids.js'

/*
 * A durable OCR job. It holds no medical content, only which document to work on and how far the
 * work got, so it can be picked up again after a restart.
 */
const jobSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('ocr') },
    documentId: { type: String, required: true },
    patientId: { type: String, required: true },
    kind: { type: String, enum: ['scan', 'regions'], default: 'scan' },
    medicineId: { type: String, default: null },
    active: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['queued', 'running', 'done', 'failed', 'cancelled'],
      default: 'queued',
    },
    stage: {
      type: String,
      enum: ['queued', 'preparing', 'reading', 'comparing', 'rereading', 'saving', 'finished'],
      default: 'queued',
    },
    attempts: { type: Number, default: 0 },
    runAfter: { type: Date, default: Date.now },
    leaseUntil: { type: Date, default: null },
    errorCode: { type: String, default: null },
  },
  { timestamps: true },
)
// At most one active job per document: a double click cannot start two.
jobSchema.index({ documentId: 1 }, { unique: true, partialFilterExpression: { active: true } })
jobSchema.index({ active: 1, status: 1, runAfter: 1 })
jobSchema.index({ documentId: 1, createdAt: -1 })

export const OcrJob = mongoose.models.OcrJob ?? mongoose.model('OcrJob', jobSchema)
