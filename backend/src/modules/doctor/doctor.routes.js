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

const filterQuery = z.object({ shareId: id.optional(), patientId: id.optional() })

const profileBody = z.object({
  specialty: text(80).optional(),
  qualifications: text(120).optional(),
  clinicName: text(120).optional(),
  clinicAddress: text(200).optional(),
  phone: text(20).optional(),
})

const consultationBody = z.object({
  visitDate: date.optional(),
  complaint: long.optional(),
  observations: long.optional(),
  assessment: long.optional(),
  plan: long.optional(),
  referencedDocumentIds: z.array(id).max(100).optional(),
})
const consultationPatch = consultationBody.partial()
const amendBody = z.object({
  text: text(2000).min(1, 'Write the correction.'),
  reason: text(300).min(1, 'Say why you are correcting the note.'),
})

const medicine = z.object({
  id: id.optional(),
  name: text(120).min(1, 'Enter the medicine name.'),
  strength: text(40).optional(),
  form: text(40).optional(),
  dose: text(60).optional(),
  frequency: text(80).optional(),
  duration: text(60).optional(),
  instructions: text(240).optional(),
})
const prescriptionBody = z.object({
  consultationId: id.nullish(),
  diagnosis: text(300).optional(),
  medicines: z.array(medicine).min(1, 'Add at least one medicine.').max(30),
  advice: text(1000).optional(),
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

export function doctorRoutes(config, svc, context) {
  const router = Router()
  const doctor = [requireAuth(config), requireRole('doctor'), context]
  const patient = [requireAuth(config), requireRole('patient')]
  const route = (method, path, schemas, handler, { status = 200 } = {}) =>
    router[method](
      path,
      ...doctor,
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

  route('get', '/doctor/dashboard', {}, (req) => svc.dashboard(did(req)))
  route('get', '/doctor/profile', {}, (req) => svc.profile(did(req)))
  route('put', '/doctor/profile', { body: profileBody }, (req) =>
    svc.updateProfile(did(req), req.body),
  )
  route('get', '/doctor/patients', {}, (req) => svc.patients(did(req)))
  route('get', '/doctor/audit', { query: auditQuery }, (req) => svc.auditTrail(did(req), req.query))
  route('get', '/doctor/shares/:shareId/overview', { params: shareParam }, (req) =>
    svc.overview(did(req), req.params.shareId),
  )

  // Medicine search is a plain lookup with no patient data; the review needs an open session.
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

  // Consultations
  route('get', '/doctor/consultations', { query: filterQuery }, (req) =>
    svc.listConsultations(did(req), req.query),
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

  // Prescriptions
  route('get', '/doctor/prescriptions', { query: filterQuery }, (req) =>
    svc.listPrescriptions(did(req), req.query),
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
    { params: idParam, body: prescriptionBody.partial() },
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

  // Lab orders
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

  // Follow-ups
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

  // Clinical documents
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

  // The patient sees only signed (and later cancelled or superseded) prescriptions.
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
  return router
}
