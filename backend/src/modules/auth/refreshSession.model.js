import mongoose from 'mongoose'
import { prefixedId } from '../../lib/ids.js'

const refreshSessionSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('ses') },
    userId: { type: String, required: true, index: true },
    authVersion: { type: Number, default: 0 },
    // All tokens descended from one sign-in share a family, so reuse of a stolen token can revoke
    // the whole chain.
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    stayLoggedIn: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    userAgent: { type: String, maxlength: 200 },
  },
  { timestamps: true },
)
// MongoDB removes expired sessions on its own.
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const RefreshSession =
  mongoose.models.RefreshSession ?? mongoose.model('RefreshSession', refreshSessionSchema)
