import mongoose from 'mongoose'
import { fieldEncryptionPlugin } from '../../lib/crypto/fieldEncryption.js'
import { prefixedId } from '../../lib/ids.js'

const list = { type: [String], default: [] }

const profileSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('prf') },
    patientId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    dateOfBirth: { type: String, required: true }, // YYYY-MM-DD, kept as a string: no time zones
    gender: { type: String, required: true },
    contactPhone: { type: String, default: null }, // required on save; older profiles lack it
    bloodGroup: { type: String, default: null },
    heightCm: { type: Number, default: null },
    weightKg: { type: Number, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pinCode: { type: String, required: true },
    conditions: list,
    allergies: list,
    medications: list,
    surgeries: list,
    hospitalisations: list,
    emergencyName: { type: String, required: true },
    emergencyRelationship: { type: String, required: true },
    emergencyPhone: { type: String, required: true },
    preferredLanguage: { type: String, required: true },
    accessibility: list,
    completedAt: { type: Date, required: true },
  },
  { timestamps: true },
)

profileSchema.plugin(fieldEncryptionPlugin, {
  fields: ['conditions[]', 'allergies[]', 'medications[]', 'surgeries[]', 'hospitalisations[]'],
})

export const PatientProfile =
  mongoose.models.PatientProfile ?? mongoose.model('PatientProfile', profileSchema)

/** API shape: the profile fields plus completedAt/updatedAt. No internal ids. */
export const profileJson = (p) => {
  const { _id, __v, patientId, createdAt, ...rest } = p.toObject()
  ;(void _id, void __v, void patientId, void createdAt)
  return {
    ...rest,
    completedAt: rest.completedAt.toISOString(),
    updatedAt: rest.updatedAt.toISOString(),
  }
}
