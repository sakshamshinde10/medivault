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
    encryptedCode: String,
    qrDoctorId: String,
    codeHash: { type: String, index: true }, // lookups use the hash; the code itself is only for the patient to read back
    documentIds: { type: [String], required: true },
    includeTimeline: { type: Boolean, default: false },
    purpose: { type: String, default: '' }, // why the patient is sharing, shown to the doctor
    includeProfile: { type: Boolean, default: false }, // allergies, conditions, medicines the patient reported
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    firstRedeemedAt: Date,
    originalDoctorId: String,
    recoveryExpiresAt: Date,
    reactivatedAt: Date,
    recoveredAt: Date,
    originalSessionExpiresAt: Date,
    currentSessionId: String,
    grants: { type: [grantSchema], default: [] }, // doctors who redeemed the code
  },
  { timestamps: true, toJSON: cleanJson },
)
shareSchema.index({ 'grants.doctorId': 1 })
shareSchema.index({ patientId: 1, revokedAt: 1, expiresAt: 1 })

export const Share = mongoose.model('Share', shareSchema)

const logSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('lg') },
    patientId: { type: String, required: true, index: true },
    shareId: { type: String, required: true },
    type: {
      type: String,
      enum: [
        'created',
        'redeemed',
        'opened',
        'viewedDocument',
        'revoked',
        'qrScanned',
        'codeEntered',
        'accessGranted',
        'accessFailed',
        'sessionClosed',
        'sessionExpired',
        'codeConsumed',
        'codeReactivated',
        'reactivatedCodeRedeemed',
      ],
      required: true,
    },
    actor: { type: String, required: true }, // "patient" or the doctor's name
    doctorId: String,
    documentTitle: { type: String, default: null },
    reason: { type: String, default: null }, // a short code such as REVOKED, never free text
    at: { type: Date, default: Date.now },
  },
  { toJSON: cleanJson },
)
logSchema.index({ patientId: 1, at: -1 })

export const AccessLog = mongoose.model('AccessLog', logSchema)

export const statusOf = (share, now = new Date()) =>
  share.revokedAt ? 'revoked' : share.expiresAt <= now ? 'expired' : 'active'
