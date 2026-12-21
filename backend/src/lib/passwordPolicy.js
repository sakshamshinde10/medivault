import { z } from 'zod'

const predictable = new Set(['password', 'passw0rd', 'qwerty', 'letmein', 'welcome', 'admin', '12345678'])

export const newPassword = z.string()
  .refine((value) => [...value].length >= 8, 'validation.passwordShort')
  .refine((value) => Buffer.byteLength(value) <= 72, 'validation.passwordBytes')
  .regex(/[A-Z]/, 'validation.passwordUpper')
  .regex(/[a-z]/, 'validation.passwordLower')
  .regex(/[0-9]/, 'validation.passwordNumber')
  .regex(/[^\p{L}\p{N}\s]/u, 'validation.passwordSpecial')
  .refine((value) => !predictable.has(value.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/\d+$/, '')) &&
    !predictable.has(value.toLowerCase().replace(/[^a-z0-9]/g, '')), 'validation.passwordCommon')
