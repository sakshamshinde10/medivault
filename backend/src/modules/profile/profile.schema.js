import { z } from 'zod'
import {
  ACCESSIBILITY_OPTIONS,
  BLOOD_GROUPS,
  GENDERS,
  INDIAN_STATES,
  LANGUAGE_CODES,
  RELATIONSHIPS,
} from '../../lib/constants.js'

const text = (max = 200) => z.string().trim().min(1, 'This is required.').max(max, 'Too long.')
const listOf = z.array(z.string().trim().min(1).max(200)).max(50)
// "" means "not given" for the optional selects.
const optionalEnum = (values) =>
  z
    .union([z.enum(values), z.literal(''), z.null()])
    .optional()
    .transform((v) => v || null)

const ageYears = (iso) => {
  const dob = new Date(`${iso}T00:00:00Z`)
  const now = new Date()
  let age = now.getUTCFullYear() - dob.getUTCFullYear()
  const before =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate())
  if (before) age -= 1
  return age
}

const dateOfBirth = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Enter a real date.')
  .refine((v) => new Date(`${v}T00:00:00Z`) <= new Date(), 'Date of birth cannot be in the future.')
  .refine((v) => ageYears(v) <= 120, 'Please check the date of birth.')

export const profileSchema = z.object({
  fullName: text(80),
  dateOfBirth,
  gender: z.enum(GENDERS, 'Choose a gender.'),
  bloodGroup: optionalEnum(BLOOD_GROUPS),
  // Optional: a patient may not know their height.
  heightCm: z
    .number()
    .min(40, 'Enter a height between 40 and 250 cm.')
    .max(250, 'Enter a height between 40 and 250 cm.')
    .nullish()
    .transform((v) => v ?? null),
  contactPhone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9][0-9]{9}$/, 'Enter a valid 10-digit mobile number.'),
  weightKg: z
    .number()
    .min(2, 'Enter a weight between 2 and 300 kg.')
    .max(300, 'Enter a weight between 2 and 300 kg.'),
  address: text(),
  city: text(80),
  state: z.enum(INDIAN_STATES, 'Choose a state.'),
  pinCode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit PIN code.'),
  conditions: listOf,
  allergies: listOf,
  medications: listOf,
  surgeries: listOf,
  hospitalisations: listOf,
  emergencyName: text(80),
  emergencyRelationship: z.enum(RELATIONSHIPS, 'Choose a relationship.'),
  emergencyPhone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9][0-9]{9}$/, 'Enter a valid 10-digit mobile number.'),
  preferredLanguage: z.enum(LANGUAGE_CODES),
  accessibility: z.array(z.enum(ACCESSIBILITY_OPTIONS)).max(ACCESSIBILITY_OPTIONS.length),
})

export const preferencesSchema = z
  .object({
    preferredLanguage: z.enum(LANGUAGE_CODES).optional(),
    accessibility: z
      .array(z.enum(ACCESSIBILITY_OPTIONS))
      .max(ACCESSIBILITY_OPTIONS.length)
      .optional(),
  })
  .refine(
    (v) => v.preferredLanguage !== undefined || v.accessibility !== undefined,
    'Provide at least one preference to update.',
  )
