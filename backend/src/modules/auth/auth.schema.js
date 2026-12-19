import { z } from 'zod'

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'))

export const registerSchema = z
  .object({
    role: z.enum(['patient', 'doctor']),
    name: z.string().trim().min(2, 'Enter your full name.').max(80),
    email,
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
  email,
  password: z.string().min(1).max(128),
})
