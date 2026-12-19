import mongoose from 'mongoose'
import { cleanJson, prefixedId } from '../../lib/ids.js'

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, default: prefixedId('usr') },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['patient', 'doctor'], required: true },
    registrationNumber: { type: String, trim: true, maxlength: 40 },
  },
  { timestamps: true, toJSON: cleanJson },
)

export const User = mongoose.models.User ?? mongoose.model('User', userSchema)

/** The only user shape that ever leaves the server. */
export const publicUser = (u) => ({
  id: u.id ?? u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  ...(u.role === 'doctor' && u.registrationNumber
    ? { registrationNumber: u.registrationNumber }
    : {}),
})
