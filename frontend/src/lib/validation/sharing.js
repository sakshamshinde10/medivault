import { z } from 'zod'

// Messages are keys in the `sharing` namespace; components translate them.
export const createShareSchema = z.object({
  documentIds: z.array(z.string()).min(1, 'validation.documents'),
  expiresInHours: z
    .number('validation.hours')
    .int('validation.hours')
    .min(1, 'validation.hours')
    .max(24 * 30, 'validation.hours'),
})

export const redeemSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'validation.codeRequired')
    .regex(/^MV-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/i, 'validation.codeFormat'),
})
