import mongoose from 'mongoose'
import { cleanJson, prefixedId } from '../../lib/ids.js'

const sideSchema = new mongoose.Schema(
  { documentId: String, date: String, value: String },
  { _id: false },
)

const conflictSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('cf') },
    patientId: { type: String, required: true, index: true },
    kind: { type: String, enum: ['medicationDose'], required: true },
    subject: { type: String, required: true },
    status: { type: String, enum: ['open', 'resolved', 'dismissed'], default: 'open' },
    choice: { type: String, default: null }, // a documentId, or 'neither'
    note: { type: String, default: null },
    sides: { type: [sideSchema], default: [] },
    // Which documents and values were compared. If it changes, earlier decisions no longer apply.
    signature: { type: String, required: true },
  },
  { timestamps: true, toJSON: cleanJson },
)
conflictSchema.index({ patientId: 1, kind: 1, subject: 1 }, { unique: true })

export const Conflict = mongoose.model('Conflict', conflictSchema)

export const conflictJson = (c) => ({
  id: c._id,
  kind: c.kind,
  subject: c.subject,
  status: c.status,
  choice: c.choice,
  note: c.note,
  sides: c.sides.map(({ documentId, date, value }) => ({ documentId, date, value })),
})
