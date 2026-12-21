import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { renderPrescriptionPdf } from '../../lib/prescriptionPdf.js'
import { searchMedicines } from '../medicines/review.js'
import { AUDIT_TYPES } from './doctor.model.js'

const id = z.string().min(1).max(40)
const idParam = z.object({ id })
const shareParam = z.object({ shareId: id })
const text = (max) => z.string().trim().max(max)
const long = text(4000)
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.')
const optionalDate = z.union([date, z.literal('')]).optional()

const filterQuery = z.object({ shareId: id.optional(), patientId: id.optional() })

const profileBody = z.object({
  specialty: text(80).optional(),
  qualifications: text(120).optional(),
  clinicName: text(120).optional(),
  clinicAddress: text(200).optional(),
  phone: text(20).optional(),
})

const consultationBody = z.object({
  patientCode: text(30).optional(),
  shareId: id.optional(),
  visitDate: date.optional(),
  complaint: long.optional(),
  symptoms: long.optional(),
  symptomDuration: text(120).optional(),
  medicalHistory: long.optional(),
  knownAllergies: long.optional(),
  currentMedications: long.optional(),
  observations: long.optional(),
  examinationNotes: long.optional(),
  diagnosis: text(300).optional(),
  assessment: long.optional(),
  plan: long.optional(),
  followUpDate: optionalDate,
  additionalNotes: long.optional(),
  referencedDocumentIds: z.array(id).max(100).optional(),
})
const consultationPatch = consultationBody.omit({ patientCode: true, shareId: true }).partial()
const amendBody = z.object({
  text: text(2000).min(1, 'Write the correction.'),
  reason: text(300).min(1, 'Say why you are correcting the note.'),
})

const medicine = z.object({
  id: id.optional(),
  name: text(120).min(1, 'Enter the medicine name.'),
  genericName: text(120).optional(),
  brandName: text(120).optional(),
  strength: text(40).optional(),
  form: text(40).optional(),
  dose: text(60).optional(),
  frequency: text(80).optional(),
  duration: text(60).optional(),
  instructions: text(240).optional(),
})

const laboratoryTestItem = z.object({
  id: id.optional(),
  testName: text(120).min(1, 'Enter the test name.'),
  category: text(60).optional(),
  reason: text(300).optional(),
  clinicalIndication: text(300).optional(),
  instructions: text(300).optional(),
  fastingRequired: z.boolean().optional(),
  priority: z.enum(['routine', 'urgent']).optional(),
})

const prescriptionBody = z
  .object({
    patientCode: text(30).optional(),
    shareId: id.optional(),
    consultationId: id.nullish(),
    diagnosis: text(300).optional(),
    medicines: z.array(medicine).max(30).default([]),
    laboratoryTests: z.array(laboratoryTestItem).max(30).default([]),
    advice: text(1000).optional(),
    followUpDate: optionalDate,
  })
  .refine((v) => v.medicines.length > 0 || v.laboratoryTests.length > 0, {
    path: ['medicines'],
    message: 'Add at least one medicine or laboratory test.',
  })
const prescriptionPatch = z
  .object({
    consultationId: id.nullish(),
    diagnosis: text(300).optional(),
    medicines: z.array(medicine).max(30).optional(),
    laboratoryTests: z.array(laboratoryTestItem).max(30).optional(),
    advice: text(1000).optional(),
    followUpDate: optionalDate,
  })
const cancelBody = z.object({ reason: text(300).min(1, 'Say why you are cancelling.') })

const testItem = z.object({
  id: id.optional(),
  name: text(120).min(1, 'Enter the test name.'),
  note: text(200).optional(),
})
const labBody = z.object({
  consultationId: id.nullish(),
  urgency: z.enum(['routine', 'urgent']).optional(),
  tests: z.array(testItem).min(1, 'Add at least one test.').max(30),
  clinicalNote: text(500).optional(),
})
const completeBody = z.object({ documentId: id })

const followUpBody = z.object({
  consultationId: id.nullish(),
  dueDate: date,
  reason: text(300).min(1, 'Say what the follow-up is for.'),
})

const clinicalDocBody = z.object({
  kind: z.enum(['certificate', 'referral', 'instructions']),
  title: text(120).min(1, 'Enter a title.'),
  recipient: text(120).optional(),
  body: text(3000).min(1, 'Write the document text.'),
})
const clinicalDocPatch = clinicalDocBody.omit({ kind: true }).partial()

const auditQuery = z.object({
  patientId: id.optional(),
  type: z.enum(AUDIT_TYPES).optional(),
})

export function doctorRoutes(config, svc, context, aiLimiter) {
  const router = Router()
  const doctor = [requireAuth(config), requireRole('doctor'), context]
  const patient = [requireAuth(config), requireRole('patient')]
  const limit = aiLimiter ? [aiLimiter] : []
  const route = (method, path, schemas, handler, { status = 200, extra = [] } = {}) =>
    router[method](
      path,
      ...doctor,
      ...extra,
      validate(schemas),
      asyncHandler(async (req, res) => res.status(status).json(await handler(req))),
    )
  const did = (req) => req.auth.id
  async function sendPdf(res, data) {
    const pdf = await renderPrescriptionPdf(data)
    res.set({
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="prescription-${data.number}.pdf"`,
      'cache-control': 'no-store',
    })
    res.send(pdf)
  }

  // Patient identification by permanent MediVault Patient ID (identity only — never records).
  route('get', '/patients/search', { query: z.object({ q: text(40) }) }, (req) =>
    svc.searchPatients(did(req), req.query.q),
  )
  route('get', '/patients/:patientId', { params: z.object({ patientId: id }) }, (req) =>
    svc.identifyPatient(did(req), req.params.patientId),
  )

  route('get', '/doctor/dashboard', { query: z.object({ view: z.literal('summary').optional() }) }, (req) =>
    svc.dashboard(did(req), req.query.view === 'summary'),
  )
  route('get', '/doctor/profile', {}, (req) => svc.profile(did(req)))
  route('put', '/doctor/profile', { body: profileBody }, (req) =>
    svc.updateProfile(did(req), req.body),
  )
  route('get', '/doctor/patients', {}, (req) => svc.patients(did(req)))
  route('get', '/doctor/audit', { query: auditQuery }, (req) => svc.auditTrail(did(req), req.query))
  route('get', '/doctor/shares/:shareId/overview', { params: shareParam }, (req) =>
    svc.overview(did(req), req.params.shareId),
  )

  // Medicine lookup & Smart Prescription AI decision support.
  route('get', '/doctor/medicines', { query: z.object({ q: text(60) }) }, (req) =>
    searchMedicines(req.query.q),
  )
  route(
    'post',
    '/doctor/shares/:shareId/medicine-review',
    {
      params: shareParam,
      body: z.object({
        medicine: text(120).min(1),
        diagnosis: text(200).optional(),
        others: z.array(text(120)).max(30).optional(),
      }),
    },
    (req) => svc.medicineReview(did(req), req.params.shareId, req.body),
  )
  route(
    'post',
    '/doctor/ai/medicine-review',
    {
      body: z.object({
        shareId: id.optional(),
        medicine: text(120).min(1),
        medicineDetails: z
          .object({
            genericName: text(120).optional(),
            brandName: text(120).optional(),
            strength: text(40).optional(),
            form: text(40).optional(),
            dose: text(60).optional(),
            route: text(40).optional(),
            frequency: text(80).optional(),
            duration: text(60).optional(),
          })
          .optional(),
        diagnosis: text(300).optional(),
        others: z.array(text(120)).max(30).optional(),
        patientContext: z
          .object({
            age: z.number().int().min(0).max(130).nullish(),
            gender: text(20).nullish(),
            allergies: z.array(text(100)).max(20).optional(),
            conditions: z.array(text(100)).max(20).optional(),
            medications: z.array(text(100)).max(20).optional(),
          })
          .optional(),
      }),
    },
    (req) => svc.smartMedicineReview(did(req), req.body),
    { extra: limit },
  )
  route(
    'post',
    '/doctor/ai/lab-test-suggestions',
    {
      body: z.object({
        diagnosis: text(300).optional(),
        complaint: long.optional(),
        symptoms: long.optional(),
        assessment: long.optional(),
        patientAge: z.number().int().min(0).max(130).nullish(),
        patientGender: text(20).nullish(),
      }),
    },
    (req) => svc.labTestSuggestions(did(req), req.body),
    { extra: limit },
  )

  // Consultations (supports direct Patient ID creation OR share-scoped creation).
  route('get', '/doctor/consultations', { query: filterQuery }, (req) =>
    svc.listConsultations(did(req), req.query),
  )
  route(
    'post',
    '/doctor/consultations',
    { body: consultationBody },
    (req) => svc.createConsultation(did(req), req.body.shareId ?? null, req.body),
    { status: 201 },
  )
  route(
    'post',
    '/doctor/shares/:shareId/consultations',
    { params: shareParam, body: consultationBody },
    (req) => svc.createConsultation(did(req), req.params.shareId, req.body),
    { status: 201 },
  )
  route('get', '/doctor/consultations/:id', { params: idParam }, (req) =>
    svc.getConsultation(did(req), req.params.id),
  )
  route('patch', '/doctor/consultations/:id', { params: idParam, body: consultationPatch }, (req) =>
    svc.updateConsultation(did(req), req.params.id, req.body),
  )
  route('post', '/doctor/consultations/:id/finalise', { params: idParam }, (req) =>
    svc.finaliseConsultation(did(req), req.params.id),
  )
  route(
    'post',
    '/doctor/consultations/:id/amendments',
    { params: idParam, body: amendBody },
    (req) => svc.amendConsultation(did(req), req.params.id, req.body),
  )

  // Prescriptions (medicines-only, lab-tests-only, or both).
  route('get', '/doctor/prescriptions', { query: filterQuery }, (req) =>
    svc.listPrescriptions(did(req), req.query),
  )
  route(
    'post',
    '/doctor/prescriptions',
    { body: prescriptionBody },
    (req) => svc.createPrescription(did(req), req.body.shareId ?? null, req.body),
    { status: 201 },
  )
  route(
    'post',
    '/doctor/shares/:shareId/prescriptions',
    { params: shareParam, body: prescriptionBody },
    (req) => svc.createPrescription(did(req), req.params.shareId, req.body),
    { status: 201 },
  )
  route('get', '/doctor/prescriptions/:id', { params: idParam }, (req) =>
    svc.getPrescription(did(req), req.params.id),
  )
  route(
    'patch',
    '/doctor/prescriptions/:id',
    { params: idParam, body: prescriptionPatch },
    (req) => svc.updatePrescription(did(req), req.params.id, req.body),
  )
  router.get(
    '/doctor/prescriptions/:id/pdf',
    ...doctor,
    validate({ params: idParam }),
    asyncHandler(async (req, res) =>
      sendPdf(res, await svc.prescriptionForPdf({ doctorId: did(req) }, req.params.id)),
    ),
  )
  route('post', '/doctor/prescriptions/:id/finalise', { params: idParam }, (req) =>
    svc.finalisePrescription(did(req), req.params.id),
  )
  route('post', '/doctor/prescriptions/:id/sign', { params: idParam }, (req) =>
    svc.signPrescription(did(req), req.params.id),
  )
  route('post', '/doctor/prescriptions/:id/cancel', { params: idParam, body: cancelBody }, (req) =>
    svc.cancelPrescription(did(req), req.params.id, req.body),
  )
  route(
    'post',
    '/doctor/prescriptions/:id/revise',
    { params: idParam },
    (req) => svc.revisePrescription(did(req), req.params.id),
    { status: 201 },
  )

  // Legacy lab orders, follow-ups, clinical documents (kept for backward compatibility).
  route('get', '/doctor/lab-orders', { query: filterQuery }, (req) =>
    svc.listLabOrders(did(req), req.query),
  )
  route(
    'post',
    '/doctor/shares/:shareId/lab-orders',
    { params: shareParam, body: labBody },
    (req) => svc.createLabOrder(did(req), req.params.shareId, req.body),
    { status: 201 },
  )
  route('get', '/doctor/lab-orders/:id', { params: idParam }, (req) =>
    svc.getLabOrder(did(req), req.params.id),
  )
  route('patch', '/doctor/lab-orders/:id', { params: idParam, body: labBody.partial() }, (req) =>
    svc.updateLabOrder(did(req), req.params.id, req.body),
  )
  route('post', '/doctor/lab-orders/:id/issue', { params: idParam }, (req) =>
    svc.issueLabOrder(did(req), req.params.id),
  )
  route('post', '/doctor/lab-orders/:id/complete', { params: idParam, body: completeBody }, (req) =>
    svc.completeLabOrder(did(req), req.params.id, req.body),
  )
  route('post', '/doctor/lab-orders/:id/cancel', { params: idParam }, (req) =>
    svc.cancelLabOrder(did(req), req.params.id),
  )

  route('get', '/doctor/follow-ups', { query: filterQuery }, (req) =>
    svc.listFollowUps(did(req), req.query),
  )
  route(
    'post',
    '/doctor/shares/:shareId/follow-ups',
    { params: shareParam, body: followUpBody },
    (req) => svc.createFollowUp(did(req), req.params.shareId, req.body),
    { status: 201 },
  )
  route('post', '/doctor/follow-ups/:id/complete', { params: idParam }, (req) =>
    svc.setFollowUp(did(req), req.params.id, 'completed'),
  )
  route('post', '/doctor/follow-ups/:id/cancel', { params: idParam }, (req) =>
    svc.setFollowUp(did(req), req.params.id, 'cancelled'),
  )

  route('get', '/doctor/clinical-documents', { query: filterQuery }, (req) =>
    svc.listClinicalDocs(did(req), req.query),
  )
  route(
    'post',
    '/doctor/shares/:shareId/clinical-documents',
    { params: shareParam, body: clinicalDocBody },
    (req) => svc.createClinicalDoc(did(req), req.params.shareId, req.body),
    { status: 201 },
  )
  route(
    'patch',
    '/doctor/clinical-documents/:id',
    { params: idParam, body: clinicalDocPatch },
    (req) => svc.updateClinicalDoc(did(req), req.params.id, req.body),
  )
  route('post', '/doctor/clinical-documents/:id/finalise', { params: idParam }, (req) =>
    svc.advanceClinicalDoc(did(req), req.params.id, 'finalised'),
  )
  route('post', '/doctor/clinical-documents/:id/sign', { params: idParam }, (req) =>
    svc.advanceClinicalDoc(did(req), req.params.id, 'signed'),
  )
  route('post', '/doctor/clinical-documents/:id/cancel', { params: idParam }, (req) =>
    svc.cancelClinicalDoc(did(req), req.params.id),
  )

  // Patient-side synchronisation (signed / finalised doctor records only).
  router.get(
    '/patient/prescriptions',
    ...patient,
    asyncHandler(async (req, res) => res.json(await svc.patientPrescriptions(req.auth.id))),
  )
  router.get(
    '/patient/prescriptions/:id/pdf',
    ...patient,
    validate({ params: idParam }),
    asyncHandler(async (req, res) =>
      sendPdf(res, await svc.prescriptionForPdf({ patientId: req.auth.id }, req.params.id)),
    ),
  )
  router.get(
    '/patient/consultations',
    ...patient,
    validate({ query: z.object({ view: z.literal('summary').optional() }) }),
    asyncHandler(async (req, res) => res.json(await svc.patientConsultations(req.auth.id, req.query.view === 'summary'))),
  )
  router.get(
    '/patient/laboratory-tests',
    ...patient,
    validate({ query: z.object({ view: z.literal('summary').optional() }) }),
    asyncHandler(async (req, res) => res.json(await svc.patientLabTests(req.auth.id, req.query.view === 'summary'))),
  )
  router.get(
    '/patient/notifications',
    ...patient,
    asyncHandler(async (req, res) => res.json(await svc.patientNotifications(req.auth.id))),
  )
  return router
}
