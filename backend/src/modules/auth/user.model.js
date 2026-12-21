import { randomInt } from 'node:crypto'
import mongoose from 'mongoose'
import { cleanJson, prefixedId } from '../../lib/ids.js'

// Crockford-like alphabet without ambiguous 0/O/1/I characters.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Generates a permanent, non-sequential MediVault Patient ID (MV-PAT-XXXXXXXX). */
export function generatePatientCode() {
  const body = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(
    '',
  )
  return `MV-PAT-${body}`
}

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('usr') },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, lowercase: true, trim: true },
    phoneNumber: { type: String, unique: true, sparse: true },
    passwordHash: { type: String, required: true, select: false },
    authVersion: { type: Number, default: 0 },
    resetTokenHash: { type: String, select: false },
    resetExpiresAt: { type: Date, select: false },
    role: { type: String, enum: ['patient', 'doctor'], required: true },
    patientCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
    registrationNumber: { type: String, trim: true, maxlength: 40 },
    profileComplete: Boolean,
    preferences: {
      preferredLanguage: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
      accessibility: { type: [String], default: [] },
    },
  },
  { timestamps: true, toJSON: cleanJson },
)

userSchema.index({ email: 1 }, { unique: true, sparse: true, name: 'email_optional_unique' })
userSchema.index({ resetTokenHash: 1 }, { unique: true, sparse: true })

export const User = mongoose.models.User ?? mongoose.model('User', userSchema)

/** Ensures an existing patient account has a permanent unique MediVault Patient ID. */
export async function ensurePatientCode(user) {
  if (!user || user.role !== 'patient' || user.patientCode) return user
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generatePatientCode()
    try {
      const updated = await User.findOneAndUpdate(
        { _id: user._id, patientCode: mongoose.trusted({ $exists: false }) },
        { $set: { patientCode: candidate } },
        { returnDocument: 'after' },
      )
      if (updated) return updated
      const existing = await User.findById(user._id)
      if (existing?.patientCode) return existing
    } catch (err) {
      if (err?.code !== 11000) throw err
    }
  }
  return user
}

/** The only user shape that ever leaves the server. */
export const publicUser = (u) => ({
  id: u.id ?? u._id,
  name: u.name,
  email: u.email,
  phoneNumber: u.phoneNumber,
  role: u.role,
  ...(u.profileComplete !== undefined && { profileComplete: u.profileComplete }),
  preferences: {
    preferredLanguage: u.preferences?.preferredLanguage ?? 'en',
    accessibility: u.preferences?.accessibility ?? [],
  },
  ...(u.role === 'patient' && u.patientCode ? { patientCode: u.patientCode } : {}),
  ...(u.role === 'doctor' && u.registrationNumber
    ? { registrationNumber: u.registrationNumber }
    : {}),
})
