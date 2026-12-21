import { z } from 'zod'
import { newPassword } from '../../lib/passwordPolicy.js'

const email = z.string().trim().max(254).toLowerCase().pipe(z.email('Enter a valid email address.'))

const phoneNumber = z
  .string()
  .trim()
  .max(32)
  .transform((value) => value.replace(/[\s()-]/g, ''))
  .transform((value) => (/^[6-9]\d{9}$/.test(value) ? '+91' + value : value))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, 'Enter a phone number with its country code.'))

const password = z.string().min(1).max(128)
const stayLoggedIn = z.boolean().default(false)

export const registerSchema = z
  .object({
    role: z.enum(['patient', 'doctor']),
    name: z.string().trim().min(2, 'Enter your full name.').max(80),
    phoneNumber,
    email: z
      .union([
        email,
        z
          .string()
          .trim()
          .length(0)
          .transform(() => undefined),
      ])
      .optional(),
    password: newPassword,
    confirmPassword: z.string().max(72),
    registrationNumber: z.string().trim().max(40).optional(),
    // The synthetic-data acknowledgement is collected and enforced in the client; not sent.
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'], message: 'validation.passwordMismatch',
  })
  .refine((v) => v.role !== 'doctor' || Boolean(v.registrationNumber), {
    path: ['registrationNumber'],
    message: 'Doctors must provide a registration number.',
  })

export const loginSchema = z.object({
  phoneNumber,
  password,
  stayLoggedIn,
})

export const enrollPhoneSchema = z.object({
  email,
  phoneNumber,
  password,
  stayLoggedIn,
})

const resetToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
export const forgotPasswordSchema = z.object({ email, language: z.enum(['en', 'hi', 'mr']).default('en') })
export const checkResetSchema = z.object({ token: resetToken })
export const resetPasswordSchema = checkResetSchema.extend({
  password: newPassword,
  confirmPassword: z.string().max(72),
}).refine((input) => input.password === input.confirmPassword, {
  path: ['confirmPassword'], message: 'validation.passwordMismatch',
})
