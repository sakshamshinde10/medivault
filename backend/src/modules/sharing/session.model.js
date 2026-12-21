import mongoose from 'mongoose'
import { cleanJson, prefixedId } from '../../lib/ids.js'

/**
 * A doctor's temporary viewing session over one patient's share. The credential is random and
 * only its hash is stored. Document ids are a snapshot of what the share authorised at the time
 * the session opened; the live share is still checked on every request.
 */
const sessionSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('ses') },
    doctorId: { type: String, required: true, index: true },
    doctorAuthVersion: { type: Number, default: 0 },
    patientId: { type: String, required: true },
    shareId: { type: String, required: true, index: true },
    documentIds: { type: [String], default: [] },
    tokenHash: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['active', 'closed', 'expired', 'revoked', 'replaced'],
      default: 'active',
      index: true,
    },
    method: { type: String, enum: ['qr', 'code'], default: 'code' },
    managedCode: Boolean,
    createdAt: { type: Date, required: true, immutable: true },
    expiresAt: { type: Date, required: true, immutable: true },
    lastActiveAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
  },
  { toJSON: cleanJson },
)

export const ViewSession = mongoose.model('ViewSession', sessionSchema)
