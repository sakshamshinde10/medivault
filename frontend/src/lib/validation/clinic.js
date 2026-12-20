import { z } from 'zod'

/*
 * Doctor-workspace forms. Drafts are lenient so clinical work is never lost; finalising enforces
 * complete medicine dosing or at least one laboratory test.
 */
const text = (max) => z.string().trim().max(max, 'validation.tooLong')
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'validation.date')
const optionalDate = z.union([date, z.literal('')]).optional()

export const consultationSchema = z.object({
  visitDate: date,
  complaint: text(4000),
  symptoms: text(4000).optional(),
  symptomDuration: text(120).optional(),
  medicalHistory: text(4000).optional(),
  knownAllergies: text(4000).optional(),
  currentMedications: text(4000).optional(),
  observations: text(4000),
  examinationNotes: text(4000).optional(),
  diagnosis: text(300).optional(),
  assessment: text(4000),
  plan: text(4000),
  followUpDate: optionalDate,
  additionalNotes: text(4000).optional(),
  referencedDocumentIds: z.array(z.string()),
})

/** At least one clinical note is needed to finalise. */
export const hasNotes = (values) =>
  [
    values.complaint,
    values.symptoms,
    values.observations,
    values.examinationNotes,
    values.diagnosis,
    values.assessment,
    values.plan,
  ].some((t) => t?.trim())

export const amendSchema = z.object({
  text: text(2000).min(1, 'validation.required'),
  reason: text(300).min(1, 'validation.required'),
})

export const MEDICINE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Cream',
  'Drops',
  'Inhaler',
]

export const MEDICINE_ROUTES = [
  'Oral',
  'Topical',
  'IV',
  'IM',
  'Inhaled',
  'Sublingual',
  'Ophthalmic',
  'Nasal',
]

const medicineBase = {
  id: z.string().optional(),
  name: text(120).min(1, 'validation.medicineName'),
  genericName: text(120).optional(),
  brandName: text(120).optional(),
  strength: text(40),
  form: text(40),
  dose: text(60),
  route: text(40).optional(),
  frequency: text(80),
  duration: text(60),
  quantity: text(40).optional(),
  instructions: text(240),
}

export const labTestSchema = z.object({
  id: z.string().optional(),
  testName: text(120).min(1, 'validation.testName'),
  category: text(60).optional(),
  reason: text(300).optional(),
  clinicalIndication: text(300).optional(),
  instructions: text(300).optional(),
  fastingRequired: z.boolean().optional(),
  priority: z.enum(['routine', 'urgent']).default('routine'),
})

export const prescriptionDraftSchema = z.object({
  diagnosis: text(300),
  advice: text(1000),
  followUpDate: optionalDate,
  medicines: z.array(z.object(medicineBase)).max(30).default([]),
  laboratoryTests: z.array(labTestSchema).max(30).default([]),
})

/** Finalising allows medicines only, laboratory tests only, or both. */
export const prescriptionFinalSchema = prescriptionDraftSchema
  .extend({
    medicines: z
      .array(
        z.object({
          ...medicineBase,
          dose: text(60).min(1, 'validation.required'),
          frequency: text(80).min(1, 'validation.required'),
          duration: text(60).min(1, 'validation.required'),
        }),
      )
      .max(30),
  })
  .refine((v) => v.medicines.length > 0 || v.laboratoryTests.length > 0, {
    path: ['medicines'],
    message: 'validation.medicines',
  })

export const blankMedicine = () => ({
  name: '',
  genericName: '',
  brandName: '',
  strength: '',
  form: '',
  dose: '',
  route: '',
  frequency: '',
  duration: '',
  quantity: '',
  instructions: '',
})

export const blankLabTest = () => ({
  testName: '',
  category: '',
  reason: '',
  clinicalIndication: '',
  instructions: '',
  fastingRequired: false,
  priority: 'routine',
})

export const cancelSchema = z.object({ reason: text(300).min(1, 'validation.required') })

export const labOrderSchema = z.object({
  urgency: z.enum(['routine', 'urgent']),
  clinicalNote: text(500),
  tests: z
    .array(z.object({ name: text(120).min(1, 'validation.testName'), note: text(200) }))
    .min(1, 'validation.tests')
    .max(30),
})

const todayIso = () => new Date().toISOString().slice(0, 10)
export const followUpSchema = z.object({
  dueDate: date.refine((d) => d >= todayIso(), 'validation.futureDate'),
  reason: text(300).min(1, 'validation.required'),
})

export const clinicalDocSchema = z.object({
  kind: z.enum(['certificate', 'referral', 'instructions']),
  title: text(120).min(1, 'validation.required'),
  recipient: text(120),
  body: text(3000).min(1, 'validation.required'),
})

export const doctorProfileSchema = z.object({
  specialty: text(80),
  qualifications: text(120),
  clinicName: text(120),
  clinicAddress: text(200),
  phone: text(20),
})
