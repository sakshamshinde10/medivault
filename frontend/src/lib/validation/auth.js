import { z } from 'zod'
import { ROLES } from '@/lib/constants'
import { matchingPasswords, newPasswordSchema } from './password'

/*
 * Messages are i18n keys (namespace "auth"); components translate them.
 * That keeps schemas free of UI text and lets errors follow the language switch.
 */
const email = z
  .string()
  .trim()
  .min(1, 'validation.emailRequired')
  .pipe(z.email('validation.emailInvalid'))

const phoneNumber = z
  .string()
  .trim()
  .max(32, 'validation.phoneInvalid')
  .refine((value) => {
    const digits = value.replace(/[\s()-]/g, '')
    return /^[6-9]\d{9}$/.test(digits) || /^\+[1-9]\d{7,14}$/.test(digits)
  }, 'validation.phoneInvalid')

export const loginSchema = z.object({
  phoneNumber,
  stayLoggedIn: z.boolean().default(false),
  password: z.string().min(1, 'validation.passwordRequired'),
})

export const enrollPhoneSchema = loginSchema.extend({ email })

export const registerSchema = z
  .object({
    role: z.enum([ROLES.PATIENT, ROLES.DOCTOR]),
    name: z.string().trim().min(2, 'validation.nameRequired'),
    phoneNumber,
    email: z.union([email, z.string().trim().length(0)]),
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, 'validation.confirmRequired'),
    registrationNumber: z.string().trim().optional(),
    consent: z.boolean().refine((v) => v === true, 'validation.consentRequired'),
  })
  .refine((v) => v.password === v.confirmPassword, matchingPasswords)
  .refine((v) => v.role !== ROLES.DOCTOR || Boolean(v.registrationNumber), {
    path: ['registrationNumber'],
    message: 'validation.registrationRequired',
  })

export const forgotPasswordSchema = z.object({ email })
export const resetPasswordSchema = z.object({
  password: newPasswordSchema,
  confirmPassword: z.string().min(1, 'validation.confirmRequired'),
}).refine((v) => v.password === v.confirmPassword, matchingPasswords)
