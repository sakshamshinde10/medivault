import mongoose from 'mongoose'
import { cleanJson, prefixedId } from '../../lib/ids.js'

const grantSchema = new mongoose.Schema(
  { doctorId: String, doctorName: String, at: Date },
  { _id: false },
)

const shareSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('shr') },
    patientId: { type: String, required: true, index: true },
    patientName: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    documentIds: { type: [String], required: true },
    includeTimeline: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    grants: { type: [grantSchema], default: [] }, // doctors who redeemed the code
  },
  { timestamps: true, toJSON: cleanJson },
)
shareSchema.index({ 'grants.doctorId': 1 })

export const Share = mongoose.model('Share', shareSchema)

const logSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('lg') },
    patientId: { type: String, required: true, index: true },
    shareId: { type: String, required: true },
    type: {
      type: String,
      enum: ['created', 'redeemed', 'opened', 'viewedDocument', 'revoked'],
      required: true,
    },
    actor: { type: String, required: true }, // "patient" or the doctor's name
    documentTitle: { type: String, default: null },
    at: { type: Date, default: Date.now },
  },
  { toJSON: cleanJson },
)
logSchema.index({ patientId: 1, at: -1 })

export const AccessLog = mongoose.model('AccessLog', logSchema)

export const statusOf = (share, now = new Date()) =>
  share.revokedAt ? 'revoked' : share.expiresAt <= now ? 'expired' : 'active'
