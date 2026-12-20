import { z } from 'zod'

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'))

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
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .max(128)
      .regex(/[A-Za-z]/, 'Include a letter.')
      .regex(/\d/, 'Include a number.'),
    registrationNumber: z.string().trim().max(40).optional(),
    // The synthetic-data acknowledgement is collected and enforced in the client; not sent.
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
