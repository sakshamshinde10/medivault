import { z } from 'zod'
import { ROLES } from '@/lib/constants'

/*
 * Messages are i18n keys (namespace "auth"); components translate them.
 * That keeps schemas free of UI text and lets errors follow the language switch.
 */
const email = z
  .string()
  .trim()
  .min(1, 'validation.emailRequired')
  .pipe(z.email('validation.emailInvalid'))

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'validation.passwordRequired'),
})

export const registerSchema = z
  .object({
    role: z.enum([ROLES.PATIENT, ROLES.DOCTOR]),
    name: z.string().trim().min(2, 'validation.nameRequired'),
    email,
    password: z
      .string()
      .min(8, 'validation.passwordShort')
      .regex(/[A-Za-z]/, 'validation.passwordLetter')
      .regex(/\d/, 'validation.passwordNumber'),
    confirmPassword: z.string().min(1, 'validation.confirmRequired'),
    registrationNumber: z.string().trim().optional(),
    consent: z.boolean().refine((v) => v === true, 'validation.consentRequired'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'validation.passwordMismatch',
  })
  .refine((v) => v.role !== ROLES.DOCTOR || Boolean(v.registrationNumber), {
    path: ['registrationNumber'],
    message: 'validation.registrationRequired',
  })
