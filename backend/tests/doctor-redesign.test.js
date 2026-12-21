import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { User } from '../src/modules/auth/user.model.js'
import { buildApp, clearDb, patientBody, useTestDb } from './helpers.js'
import { fakeExtractor } from './documents.helpers.js'

let cleanup
beforeAll(async () => {
  cleanup = await useTestDb()
})
afterAll(async () => {
  await cleanup()
})
beforeEach(clearDb)

async function setup() {
  const aiAnswer = async (prompt) => {
    if (prompt.includes('chiefComplaint')) {
      return {
        note: 'Based on fever and fatigue, consider baseline blood tests.',
        suggestions: [
          {
            testName: 'Complete Blood Count (CBC)',
            category: 'Hematology',
            reason: 'Evaluate infection or anemia.',
            clinicalIndication: 'Fever and fatigue',
            fastingRequired: false,
            priority: 'routine',
          },
        ],
      }
    }
    return {
      verdict: 'review_required',
      summary: 'Confirm allergy history and kidney function before prescribing.',
      checked: ['Diagnosis alignment', 'Recorded allergies'],
      concerns: [],
      missingInformation: ['No allergies recorded in patient profile.'],
      nextSteps: ['Verify allergies with the patient.'],
      alternatives: [],
    }
  }
  const extractor = fakeExtractor(undefined, undefined, aiAnswer)
  const app = buildApp({}, { extractor })

  const reg = async (body) => {
    const res = await request(app).post('/api/v1/auth/register').send(body)
    return {
      user: res.body.user,
      auth: { Authorization: `Bearer ${res.body.token}` },
    }
  }

  const p1 = await reg(patientBody())
  const p2 = await reg(patientBody({ email: 'second@example.test', name: 'Second Patient' }))
  const doc = await reg({
    role: 'doctor',
    phoneNumber: '9000000001',
    name: 'Dr. Meera Rao',
    email: 'dr.rao@example.test',
    password: 'SyntheticPatient42!',
    confirmPassword: 'SyntheticPatient42!',
    registrationNumber: 'MMC-2026-001',
    consent: true,
  })
  return { app, p1, p2, doc }
}

describe('MediVault Patient ID & direct clinical workflow', () => {
  it('assigns a permanent unique MV-PAT-XXXXXXXX ID to every registered patient', async () => {
    const { app, p1, p2, doc } = await setup()
    expect(p1.user.patientCode).toMatch(/^MV-PAT-[A-HJ-NP-Z2-9]{8}$/)
    expect(p2.user.patientCode).toMatch(/^MV-PAT-[A-HJ-NP-Z2-9]{8}$/)
    expect(p1.user.patientCode).not.toBe(p2.user.patientCode)
    expect(doc.user.patientCode).toBeUndefined()

    const me = await request(app).get('/api/v1/auth/me').set(p1.auth)
    expect(me.body.user.patientCode).toBe(p1.user.patientCode)
  })

  it('backfills a permanent MV-PAT-XXXXXXXX ID on login for existing patients without one', async () => {
    const { app, p1 } = await setup()
    // Simulate a legacy patient record created before patientCode existed.
    await User.collection.updateOne({ _id: p1.user.id }, { $unset: { patientCode: '' } })
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ phoneNumber: p1.user.phoneNumber, password: patientBody().password })
    expect(login.status).toBe(200)
    expect(login.body.user.patientCode).toMatch(/^MV-PAT-[A-HJ-NP-Z2-9]{8}$/)
  })

  it('lets a doctor verify patient identity by Patient ID without exposing private records', async () => {
    const { app, p1, doc } = await setup()
    const found = await request(app)
      .get(`/api/v1/patients/${p1.user.patientCode}`)
      .set(doc.auth)
    expect(found.status).toBe(200)
    expect(found.body).toMatchObject({
      patientCode: p1.user.patientCode,
      name: p1.user.name,
      hasAuthorisedAccess: false,
    })
    expect(found.body.documents).toBeUndefined()
    expect(found.body.allergies).toBeUndefined()

    // Patients cannot enumerate other patients.
    expect(
      (await request(app).get(`/api/v1/patients/${p1.user.patientCode}`).set(p1.auth)).status,
    ).toBe(403)
  })

  it('supports consultation & lab-test-only prescription for a patient with no prior records, synced to patient account', async () => {
    const { app, p1, p2, doc } = await setup()

    // 1. Direct consultation using Patient ID (no share required).
    const cRes = await request(app)
      .post('/api/v1/doctor/consultations')
      .set(doc.auth)
      .send({
        patientCode: p1.user.patientCode,
        complaint: 'Persistent fever',
        symptoms: 'Fever, body ache',
        symptomDuration: '3 days',
        diagnosis: 'Acute febrile illness',
        assessment: 'Needs baseline labs',
        plan: 'Hydration and CBC review',
        followUpDate: '2026-12-28',
      })
    expect(cRes.status).toBe(201)
    expect(cRes.body.patientId).toBe(p1.user.id)

    // Draft consultation must NOT appear in patient portal yet.
    expect((await request(app).get('/api/v1/patient/consultations').set(p1.auth)).body).toHaveLength(
      0,
    )

    // Finalise consultation -> visible to p1 only.
    const finC = await request(app)
      .post(`/api/v1/doctor/consultations/${cRes.body.id}/finalise`)
      .set(doc.auth)
    expect(finC.status).toBe(200)
    const p1Consults = (await request(app).get('/api/v1/patient/consultations').set(p1.auth)).body
    expect(p1Consults).toHaveLength(1)
    expect(p1Consults[0]).toMatchObject({
      source: 'doctorEntered',
      diagnosis: 'Acute febrile illness',
    })
    expect((await request(app).get('/api/v1/patient/consultations').set(p2.auth)).body).toHaveLength(
      0,
    )

    // 2. Laboratory-tests-only prescription (0 medicines allowed!).
    const rxRes = await request(app)
      .post('/api/v1/doctor/prescriptions')
      .set(doc.auth)
      .send({
        consultationId: cRes.body.id,
        diagnosis: 'Acute febrile illness',
        medicines: [],
        laboratoryTests: [
          {
            testName: 'Complete Blood Count (CBC)',
            category: 'Hematology',
            reason: 'Rule out infection / thrombocytopenia',
            fastingRequired: false,
            priority: 'urgent',
          },
        ],
        followUpDate: '2026-12-28',
      })
    expect(rxRes.status).toBe(201)
    expect((await request(app).post(`/api/v1/doctor/prescriptions/${rxRes.body.id}/finalise`).set(doc.auth)).status).toBe(200)
    expect((await request(app).post(`/api/v1/doctor/prescriptions/${rxRes.body.id}/sign`).set(doc.auth)).status).toBe(200)

    // Patient receives synced prescription, lab test request & notifications; p2 receives nothing.
    const p1Labs = (await request(app).get('/api/v1/patient/laboratory-tests').set(p1.auth)).body
    expect(p1Labs).toHaveLength(1)
    expect(p1Labs[0]).toMatchObject({
      testName: 'Complete Blood Count (CBC)',
      priority: 'urgent',
      source: 'doctorEntered',
    })
    expect((await request(app).get('/api/v1/patient/laboratory-tests').set(p2.auth)).body).toHaveLength(0)

    const p1Notes = (await request(app).get('/api/v1/patient/notifications').set(p1.auth)).body
    expect(p1Notes.length).toBeGreaterThanOrEqual(2)

    // Dashboard reflects totalConsultations and totalPrescriptionsIssued.
    const dash = (await request(app).get('/api/v1/doctor/dashboard').set(doc.auth)).body
    expect(dash.counts.totalConsultations).toBe(1)
    expect(dash.counts.totalPrescriptionsIssued).toBe(1)
  })

  it('provides Smart Prescription AI review and AI lab test suggestions without auto-prescribing', async () => {
    const { app, doc } = await setup()
    const review = await request(app)
      .post('/api/v1/doctor/ai/medicine-review')
      .set(doc.auth)
      .send({
        medicine: 'Metformin',
        diagnosis: 'Type 2 diabetes',
        medicineDetails: { strength: '500 mg', form: 'Tablet', frequency: 'twice daily' },
      })
    expect(review.status).toBe(200)
    expect(review.body.aiEnhanced).toBe(true)
    expect(review.body.verdict).toBe('review_required')
    expect(review.body.missingInformation.length).toBeGreaterThan(0)

    const labSug = await request(app)
      .post('/api/v1/doctor/ai/lab-test-suggestions')
      .set(doc.auth)
      .send({ diagnosis: 'Fever', symptoms: 'fatigue' })
    expect(labSug.status).toBe(200)
    expect(labSug.body.aiSuggested).toBe(true)
    expect(labSug.body.suggestions[0].testName).toBe('Complete Blood Count (CBC)')
  })
})
