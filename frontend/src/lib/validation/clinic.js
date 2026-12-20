import { z } from 'zod'

/*
 * Doctor-workspace forms. Messages are keys in the `clinic` namespace (validation.*); components
 * translate them. Drafts are lenient so work is never lost; finalising needs a complete record.
 */
const text = (max) => z.string().trim().max(max, 'validation.tooLong')
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'validation.date')

export const consultationSchema = z.object({
  visitDate: date,
  complaint: text(4000),
  observations: text(4000),
  assessment: text(4000),
  plan: text(4000),
  referencedDocumentIds: z.array(z.string()),
})

/** At least one note is needed to finalise. */
export const hasNotes = (values) =>
  [values.complaint, values.observations, values.assessment, values.plan].some((t) => t?.trim())

export const amendSchema = z.object({
  text: text(2000).min(1, 'validation.required'),
  reason: text(300).min(1, 'validation.required'),
})

const medicineBase = {
  id: z.string().optional(),
  name: text(120).min(1, 'validation.medicineName'),
  strength: text(40),
  form: text(40),
  dose: text(60),
  frequency: text(80),
  duration: text(60),
  instructions: text(240),
}

export const prescriptionDraftSchema = z.object({
  diagnosis: text(300),
  advice: text(1000),
  medicines: z.array(z.object(medicineBase)).min(1, 'validation.medicines').max(30),
})

/** Everything a signed prescription needs. */
export const prescriptionFinalSchema = prescriptionDraftSchema.extend({
  medicines: z
    .array(
      z.object({
        ...medicineBase,
        dose: text(60).min(1, 'validation.required'),
        frequency: text(80).min(1, 'validation.required'),
        duration: text(60).min(1, 'validation.required'),
      }),
    )
    .min(1, 'validation.medicines')
    .max(30),
})

export const blankMedicine = () => ({
  name: '',
  strength: '',
  form: '',
  dose: '',
  frequency: '',
  duration: '',
  instructions: '',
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
