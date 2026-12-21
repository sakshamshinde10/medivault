import { z } from 'zod'

const predictable = new Set(['password', 'passw0rd', 'qwerty', 'letmein', 'welcome', 'admin', '12345678'])
export const passwordRules = [
  ['passwordShort', (value) => [...value].length >= 8],
  ['passwordUpper', (value) => /[A-Z]/.test(value)],
  ['passwordLower', (value) => /[a-z]/.test(value)],
  ['passwordNumber', (value) => /[0-9]/.test(value)],
  ['passwordSpecial', (value) => /[^\p{L}\p{N}\s]/u.test(value)],
]

const isCommon = (value) => {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, '')
  return predictable.has(normalized) || predictable.has(normalized.replace(/\d+$/, ''))
}

export const newPasswordSchema = passwordRules.reduce(
  (schema, [key, check]) => schema.refine(check, `validation.${key}`),
  z.string().refine((value) => new TextEncoder().encode(value).length <= 72, 'validation.passwordBytes'),
).refine((value) => !isCommon(value), 'validation.passwordCommon')

export const matchingPasswords = {
  path: ['confirmPassword'],
  message: 'validation.passwordMismatch',
}

export function passwordStrength(value) {
  const compact = value.toLowerCase().replace(/\s+/g, '')
  const unique = new Set(compact).size
  if (isCommon(value) || unique < 5 || /^(.*)\1{2,}$/.test(compact) || value.length < 8) return 1
  if (value.length >= 16 && unique >= 10) return 4
  if (value.length >= 12 && unique >= 8) return 3
  return 2
}
