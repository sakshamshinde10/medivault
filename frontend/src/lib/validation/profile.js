import { z } from 'zod'
import {
  ACCESSIBILITY_OPTIONS,
  BLOOD_GROUPS,
  GENDERS,
  INDIAN_STATES,
  RELATIONSHIPS,
} from '@/lib/constants/india'
import { LANGUAGES } from '@/lib/constants'

// Messages are keys in the `profile` namespace; components translate them.
const required = z.string().trim().min(1, 'validation.required')

const list = z
  .object({ none: z.boolean(), text: z.string() })
  .refine((v) => v.none || v.text.split('\n').some((line) => line.trim()), {
    message: 'validation.listRequired',
    path: ['text'],
  })

const ageYears = (iso) => {
  const dob = new Date(iso)
  const now = new Date()
  let age = now.getFullYear() - dob.getFullYear()
  const beforeBirthday =
    now.getMonth() < dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())
  if (beforeBirthday) age -= 1
  return age
}

export const profileSchema = z.object({
  fullName: required.max(80, 'validation.tooLong'),
  dateOfBirth: z
    .string()
    .min(1, 'validation.dobRequired')
    .refine(
      (v) => !Number.isNaN(Date.parse(v)) && new Date(v) <= new Date(),
      'validation.dobFuture',
    )
    .refine((v) => Number.isNaN(Date.parse(v)) || ageYears(v) <= 120, 'validation.dobRange'),
  gender: z.enum(GENDERS, 'validation.required'),
  bloodGroup: z.union([z.enum(BLOOD_GROUPS), z.literal('')]),

  // Optional: an empty box arrives as NaN (valueAsNumber), which means "not given".
  heightCm: z.preprocess(
    (v) => (v === '' || v == null || Number.isNaN(v) ? undefined : v),
    z
      .number('validation.height')
      .min(40, 'validation.height')
      .max(250, 'validation.height')
      .optional(),
  ),
  weightKg: z.number('validation.weight').min(2, 'validation.weight').max(300, 'validation.weight'),

  contactPhone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9][0-9]{9}$/, 'validation.phone'),

  address: required.max(200, 'validation.tooLong'),
  city: required.max(80, 'validation.tooLong'),
  state: z.enum(INDIAN_STATES, 'validation.required'),
  pinCode: z
    .string()
    .trim()
    .regex(/^[1-9][0-9]{5}$/, 'validation.pin'),

  conditions: list,
  allergies: list,
  medications: list,
  surgeries: list,
  hospitalisations: list,

  emergencyName: required.max(80, 'validation.tooLong'),
  emergencyRelationship: z.enum(RELATIONSHIPS, 'validation.required'),
  emergencyPhone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9][0-9]{9}$/, 'validation.phone'),

  preferredLanguage: z.enum(LANGUAGES.map((l) => l.code)),
  accessibility: z.array(z.enum(ACCESSIBILITY_OPTIONS)),
})

export const LIST_FIELDS = [
  'conditions',
  'allergies',
  'medications',
  'surgeries',
  'hospitalisations',
]

export { ageYears }
