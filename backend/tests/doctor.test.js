import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createLocalStorage } from '../src/lib/storage.js'
import { Prescription } from '../src/modules/doctor/doctor.model.js'
import { buildApp, clearDb, patientBody, useTestDb, viewingApi, validProfile } from './helpers.js'
import {
  bloodRaw,
  bySeed,
  dischargeRaw,
  fakeExtractor,
  pdfBytes,
  rxRaw,
} from './documents.helpers.js'

let cleanup
let dir
beforeAll(async () => {
  cleanup = await useTestDb()
  dir = await mkdtemp(path.join(os.tmpdir(), 'mv-doctor-'))
})
afterAll(async () => {
  await cleanup()
  await rm(dir, { recursive: true, force: true })
})
beforeEach(clearDb)

async function setup() {
  const clock = { t: new Date('2026-06-01T10:00:00Z') }
  const extractor = fakeExtractor(
    bySeed({ rx: rxRaw('500 mg'), dis: dischargeRaw('250 mg'), cbc: bloodRaw() }),
  )
  const app = buildApp({}, { extractor, storage: createLocalStorage(dir), now: () => clock.t })
  const register = async (body) => {
    const res = await request(app).post('/api/v1/auth/register').send(body)
    return { Authorization: `Bearer ${res.body.token}` }
  }
  const patient = await register(patientBody())
  const other = await register(patientBody({ email: 'ravi@example.test', name: 'Ravi K' }))
  const doctor = await register({
    role: 'doctor',
    phoneNumber: '9000000001',
    name: 'Dr. Rohan Kulkarni',
    email: 'dr@example.test',
    password: 'SyntheticPatient42!',
    confirmPassword: 'SyntheticPatient42!',
    registrationNumber: 'MH-12345',
  })
  const doctor2 = await register({
    role: 'doctor',
    phoneNumber: '9000000002',
    name: 'Dr. Meera Rao',
    email: 'dr2@example.test',
    password: 'SyntheticPatient42!',
    confirmPassword: 'SyntheticPatient42!',
    registrationNumber: 'MH-67890',
  })
  const api = viewingApi(app)
  const add = async (seed) => {
    const res = await request(app)
      .post('/api/v1/documents')
      .set(patient)
      .attach('file', pdfBytes(seed), `${seed}.pdf`)
    await app.locals.queue.idle()
    return res.body.documentId
  }
  const rx = await add('rx')
  const dis = await add('dis')
  const cbc = await add('cbc')
  await api('put', '/patient/profile', patient, validProfile())
  const share = async (over = {}) => {
    const s = (
      await api('post', '/shares', patient, {
        documentIds: [rx, dis],
        expiresInHours: 24,
        includeTimeline: true,
        includeProfile: true,
        purpose: 'Follow-up visit',
        ...over,
      })
    ).body
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    return s
  }
  const rxBody = (over = {}) => ({
    diagnosis: 'Type 2 diabetes',
    medicines: [
      {
        name: 'Metformin',
        strength: '500 mg',
        dose: '1 tablet',
        frequency: 'twice daily',
        duration: '30 days',
      },
      { name: 'Vitamin B12', dose: '1 tablet', frequency: 'once daily', duration: '60 days' },
    ],
    advice: 'Review in a month.',
    ...over,
  })
  return { app, clock, patient, other, doctor, doctor2, rx, dis, cbc, api, share, rxBody }
}

describe('permission enforcement', () => {
  it('requires a doctor account and a redeemed share for every request', async () => {
    const { api, patient, doctor, doctor2, share, rx } = await setup()
    const s = await share()
    expect((await api('get', '/doctor/dashboard', patient)).status).toBe(403)
    expect((await api('get', '/doctor/dashboard', {})).status).toBe(401)
    // A doctor who never redeemed the code gets "not found", never a hint the share exists.
    for (const [method, url, body] of [
      ['get', `/doctor/shares/${s.id}/overview`],
      ['post', `/doctor/shares/${s.id}/consultations`, { complaint: 'x' }],
      ['post', `/doctor/shares/${s.id}/follow-ups`, { dueDate: '2026-06-10', reason: 'x' }],
    ]) {
      expect((await api(method, url, doctor2, body)).status).toBe(404)
    }
    const c = await api('post', `/doctor/shares/${s.id}/consultations`, doctor, {
      referencedDocumentIds: [rx],
    })
    expect(c.status).toBe(201)
  })

  it('blocks revoked and expired shares for every doctor action', async () => {
    const { api, patient, doctor, clock, share, rxBody } = await setup()
    const a = await share()
    const draft = (await api('post', `/doctor/shares/${a.id}/prescriptions`, doctor, rxBody())).body
    await api('post', `/shares/${a.id}/revoke`, patient)
    for (const [method, url, body] of [
      ['get', `/doctor/shares/${a.id}/overview`],
      ['post', `/doctor/shares/${a.id}/consultations`, {}],
      ['post', `/doctor/shares/${a.id}/prescriptions`, rxBody()],
      ['post', `/doctor/prescriptions/${draft.id}/finalise`],
      ['patch', `/doctor/prescriptions/${draft.id}`, { advice: 'x' }],
    ]) {
      const res = await api(method, url, doctor, body)
      expect([res.status, res.body.code]).toEqual([410, 'REVOKED'])
    }
    const b = await share()
    clock.t = new Date(clock.t.getTime() + 25 * 3_600_000)
    const res = await api('get', `/doctor/shares/${b.id}/overview`, doctor)
    expect([res.status, res.body.code]).toEqual([410, 'EXPIRED'])
  })

  it('never lets a doctor reference a document outside the share or of another patient', async () => {
    const { api, doctor, cbc, share } = await setup()
    const s = await share() // cbc is NOT in this share
    const c = await api('post', `/doctor/shares/${s.id}/consultations`, doctor, {
      referencedDocumentIds: [cbc],
    })
    expect(c.status).toBe(422)
    const lab = (
      await api('post', `/doctor/shares/${s.id}/lab-orders`, doctor, {
        tests: [{ name: 'CBC' }],
      })
    ).body
    await api('post', `/doctor/lab-orders/${lab.id}/issue`, doctor)
    const done = await api('post', `/doctor/lab-orders/${lab.id}/complete`, doctor, {
      documentId: cbc,
    })
    expect(done.status).toBe(422)
  })

  it('shows another doctor nothing of a colleague’s records', async () => {
    const { api, doctor, doctor2, patient, share, rxBody } = await setup()
    const s = await share()
    const rx = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, rxBody())).body
    const c = (
      await api('post', `/doctor/shares/${s.id}/consultations`, doctor, { complaint: 'x' })
    ).body
    for (const [method, url, body] of [
      ['get', `/doctor/prescriptions/${rx.id}`],
      ['post', `/doctor/prescriptions/${rx.id}/finalise`],
      ['post', `/doctor/prescriptions/${rx.id}/sign`],
      ['get', `/doctor/consultations/${c.id}`],
      ['post', `/doctor/consultations/${c.id}/finalise`],
      ['post', `/doctor/consultations/${c.id}/amendments`, { text: 'a', reason: 'b' }],
    ]) {
      expect((await api(method, url, doctor2, body)).status).toBe(404)
    }
    expect((await api('get', '/doctor/prescriptions', doctor2)).body).toEqual([])
    expect((await api('get', '/patient/prescriptions', patient)).body).toEqual([])
  })
})

describe('patient overview', () => {
  it('shows only shared documents, with provenance, and only the permitted extras', async () => {
    const { api, doctor, patient, share, rx, dis, cbc } = await setup()
    const full = await share()
    const ov = (await api('get', `/doctor/shares/${full.id}/overview`, doctor)).body
    expect(ov.documents.map((d) => d.id).sort()).toEqual([rx, dis].sort())
    expect(JSON.stringify(ov)).not.toContain(cbc)
    expect(ov.allergies).toEqual([
      { name: 'Penicillin - rash', source: 'patientReported', documentId: null },
    ])
    expect(ov.medications.some((m) => m.name === 'Metformin' && m.source === 'document')).toBe(true)
    expect(ov.timeline).not.toBeNull()
    expect(ov.share.purpose).toBe('Follow-up visit')
    expect(ov.patient.gender).toBe('female')

    const narrow = (
      await api('post', '/shares', patient, {
        documentIds: [rx],
        expiresInHours: 24,
      })
    ).body
    await api('post', '/doctor/redeem', doctor, { code: narrow.code })
    const small = (await api('get', `/doctor/shares/${narrow.id}/overview`, doctor)).body
    expect(small.allergies).toEqual([])
    expect(small.patient).toBeNull()
    expect(small.timeline).toBeNull()
    expect(small.documents.map((d) => d.id)).toEqual([rx])
  })

  it('lists lab history with the report’s own range only', async () => {
    const { api, doctor, cbc, share } = await setup()
    const s = await share({ documentIds: [cbc] })
    const ov = (await api('get', `/doctor/shares/${s.id}/overview`, doctor)).body
    const hb = ov.labs.find((l) => l.key === 'hemoglobin')
    expect(hb.readings[0]).toMatchObject({
      value: 10.2,
      reference: '12.0 - 16.0',
      position: 'below',
    })
    const plt = ov.labs.find((l) => l.key === 'platelets')
    expect(plt.readings[0].reference).toBeNull()
    expect(plt.readings[0].position).toBeNull() // no range printed, so none is invented
  })
})

describe('consultations', () => {
  it('saves drafts, finalises, and then only accepts recorded amendments', async () => {
    const { api, doctor, share, rx } = await setup()
    const s = await share()
    const created = (
      await api('post', `/doctor/shares/${s.id}/consultations`, doctor, {
        complaint: 'Fatigue',
        referencedDocumentIds: [rx],
      })
    ).body
    expect(created).toMatchObject({
      status: 'draft',
      visitDate: '2026-06-01',
      complaint: 'Fatigue',
    })
    const edited = await api('patch', `/doctor/consultations/${created.id}`, doctor, {
      assessment: 'Likely iron deficiency',
    })
    expect(edited.body.assessment).toBe('Likely iron deficiency')

    const done = await api('post', `/doctor/consultations/${created.id}/finalise`, doctor)
    expect(done.body.status).toBe('finalised')
    const blocked = await api('patch', `/doctor/consultations/${created.id}`, doctor, {
      complaint: 'changed',
    })
    expect([blocked.status, blocked.body.code]).toEqual([409, 'IMMUTABLE'])

    const amended = await api('post', `/doctor/consultations/${created.id}/amendments`, doctor, {
      text: 'Complaint was fatigue for 2 weeks.',
      reason: 'Duration missing',
    })
    expect(amended.body.complaint).toBe('Fatigue') // the original never changes
    expect(amended.body.amendments).toHaveLength(1)
    expect(
      (await api('post', `/doctor/consultations/${created.id}/amendments`, doctor, {})).status,
    ).toBe(422)
  })

  it('refuses to finalise empty notes', async () => {
    const { api, doctor, share } = await setup()
    const s = await share()
    const c = (await api('post', `/doctor/shares/${s.id}/consultations`, doctor, {})).body
    expect((await api('post', `/doctor/consultations/${c.id}/finalise`, doctor)).status).toBe(422)
  })
})

describe('prescriptions', () => {
  it('runs draft -> finalised -> signed, then freezes, and the patient sees only the signed one', async () => {
    const { api, doctor, patient, share, rxBody } = await setup()
    const s = await share()
    const draft = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, rxBody())).body
    expect(draft).toMatchObject({
      status: 'draft',
      registrationNumber: 'MH-12345',
      patientGender: 'female',
    })
    expect(draft.number).toMatch(/^RX-20260601-\d{4}$/)
    expect(draft.medicines).toHaveLength(2)
    expect((await api('get', '/patient/prescriptions', patient)).body).toEqual([]) // draft is private

    const edited = await api('patch', `/doctor/prescriptions/${draft.id}`, doctor, {
      medicines: [
        ...draft.medicines,
        { name: 'Iron', dose: '1', frequency: 'daily', duration: '1 month' },
      ],
    })
    expect(edited.body.medicines).toHaveLength(3)

    expect((await api('post', `/doctor/prescriptions/${draft.id}/sign`, doctor)).status).toBe(409)
    const fin = await api('post', `/doctor/prescriptions/${draft.id}/finalise`, doctor)
    expect(fin.body.status).toBe('finalised')
    expect((await api('get', '/patient/prescriptions', patient)).body).toEqual([]) // finalised is not signed
    expect(
      (await api('patch', `/doctor/prescriptions/${draft.id}`, doctor, { advice: 'x' })).status,
    ).toBe(409)

    const signed = (await api('post', `/doctor/prescriptions/${draft.id}/sign`, doctor)).body
    expect(signed).toMatchObject({ status: 'signed', signedBy: 'Dr. Rohan Kulkarni' })
    const seen = (await api('get', '/patient/prescriptions', patient)).body
    expect(seen).toEqual([
      expect.objectContaining({
        id: draft.id,
        status: 'signed',
        doctorName: 'Dr. Rohan Kulkarni',
        signedAt: '2026-06-01T10:00:00.000Z',
      }),
    ])
    expect(seen[0].medicines).toHaveLength(3)
  })

  it('needs complete medicines to finalise', async () => {
    const { api, doctor, share } = await setup()
    const s = await share()
    const draft = (
      await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, {
        medicines: [{ name: 'Metformin' }],
      })
    ).body
    const res = await api('post', `/doctor/prescriptions/${draft.id}/finalise`, doctor)
    expect(res.status).toBe(422)
    expect(res.body.details).toHaveProperty(['medicines.0'])
    expect(
      (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, { medicines: [] })).status,
    ).toBe(422)
  })

  it('cancels with a reason and supersedes through a revision', async () => {
    const { api, doctor, patient, share, rxBody } = await setup()
    const s = await share()
    const sign = async (body) => {
      const d = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, body)).body
      await api('post', `/doctor/prescriptions/${d.id}/finalise`, doctor)
      return (await api('post', `/doctor/prescriptions/${d.id}/sign`, doctor)).body
    }
    const first = await sign(rxBody())
    const revision = (await api('post', `/doctor/prescriptions/${first.id}/revise`, doctor)).body
    expect(revision).toMatchObject({ status: 'draft', supersedesId: first.id })
    await api('post', `/doctor/prescriptions/${revision.id}/finalise`, doctor)
    await api('post', `/doctor/prescriptions/${revision.id}/sign`, doctor)
    expect((await api('get', `/doctor/prescriptions/${first.id}`, doctor)).body).toMatchObject({
      status: 'superseded',
      supersededById: revision.id,
    })

    const second = await sign(rxBody())
    expect(
      (await api('post', `/doctor/prescriptions/${second.id}/cancel`, doctor, {})).status,
    ).toBe(422)
    const cancelled = await api('post', `/doctor/prescriptions/${second.id}/cancel`, doctor, {
      reason: 'Wrong dose',
    })
    expect(cancelled.body).toMatchObject({ status: 'cancelled', cancelReason: 'Wrong dose' })
    const statuses = (await api('get', '/patient/prescriptions', patient)).body.map((r) => r.status)
    expect(statuses.sort()).toEqual(['cancelled', 'signed', 'superseded'])
  })

  it('keeps a signed prescription out of the patient’s uploaded documents', async () => {
    const { api, doctor, patient, share, rxBody, app } = await setup()
    const s = await share()
    const before = (await request(app).get('/api/v1/documents').set(patient)).body
    const d = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, rxBody())).body
    await api('post', `/doctor/prescriptions/${d.id}/finalise`, doctor)
    await api('post', `/doctor/prescriptions/${d.id}/sign`, doctor)
    expect((await request(app).get('/api/v1/documents').set(patient)).body).toEqual(before)
  })
})

describe('lab orders', () => {
  it('drafts, issues and completes with values taken from an uploaded report', async () => {
    const { api, doctor, cbc, share } = await setup()
    const s = await share({ documentIds: [cbc] })
    const lab = (
      await api('post', `/doctor/shares/${s.id}/lab-orders`, doctor, {
        urgency: 'urgent',
        tests: [{ name: 'Complete blood count' }],
      })
    ).body
    expect(lab).toMatchObject({ status: 'draft', urgency: 'urgent' })
    expect(
      (await api('post', `/doctor/lab-orders/${lab.id}/complete`, doctor, { documentId: cbc }))
        .status,
    ).toBe(409)
    const issued = await api('post', `/doctor/lab-orders/${lab.id}/issue`, doctor)
    expect(issued.body.status).toBe('issued')
    const done = (
      await api('post', `/doctor/lab-orders/${lab.id}/complete`, doctor, { documentId: cbc })
    ).body
    expect(done.status).toBe('completed')
    expect(done.results.find((r) => r.key === 'hemoglobin')).toMatchObject({ value: '10.2' })
    expect(done.resultDocumentId).toBe(cbc)
  })

  it('cancels and rejects results from documents with no lab values', async () => {
    const { api, doctor, rx, share } = await setup()
    const s = await share()
    const lab = (
      await api('post', `/doctor/shares/${s.id}/lab-orders`, doctor, { tests: [{ name: 'HbA1c' }] })
    ).body
    await api('post', `/doctor/lab-orders/${lab.id}/issue`, doctor)
    expect(
      (await api('post', `/doctor/lab-orders/${lab.id}/complete`, doctor, { documentId: rx }))
        .status,
    ).toBe(422)
    expect((await api('post', `/doctor/lab-orders/${lab.id}/cancel`, doctor)).body.status).toBe(
      'cancelled',
    )
  })
})

describe('follow-ups', () => {
  it('derives upcoming and overdue, and can be completed', async () => {
    const { api, doctor, clock, share } = await setup()
    const s = await share({ expiresInHours: 720 })
    const make = async (dueDate) =>
      (
        await api('post', `/doctor/shares/${s.id}/follow-ups`, doctor, {
          dueDate,
          reason: 'Review',
        })
      ).body
    expect(
      (
        await api('post', `/doctor/shares/${s.id}/follow-ups`, doctor, {
          dueDate: '2026-05-01',
          reason: 'x',
        })
      ).status,
    ).toBe(422)
    const a = await make('2026-06-10')
    expect(a.status).toBe('upcoming')
    clock.t = new Date('2026-06-20T10:00:00Z')
    const list = (await api('get', '/doctor/follow-ups', doctor)).body
    expect(list[0].status).toBe('overdue')
    const fresh = await share({ expiresInHours: 1 })
    expect(fresh.id).not.toBe(s.id)
    const done = await api('post', `/doctor/follow-ups/${a.id}/complete`, doctor)
    expect(done.body.status).toBe('completed')
  })
})

it('omits retired prescription fields from new drafts and preserves values on historical rows', async () => {
  const { api, doctor, share, rxBody } = await setup()
  const s = await share()
  const input = rxBody()
  const { body: draft, status } = await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, {
    ...input, medicines: [{ ...input.medicines[0], route: 'Oral', quantity: '30 tablets' }],
  })
  expect(status).toBe(201)
  expect(draft.medicines[0]).toMatchObject({ route: '', quantity: '', dose: '1 tablet' })
  const legacy = await Prescription.findById(draft.id)
  Object.assign(legacy.medicines[0], { route: 'Oral', quantity: '30 tablets' })
  await legacy.save()
  const edited = await api('patch', `/doctor/prescriptions/${draft.id}`, doctor, {
    medicines: [{ ...input.medicines[0], id: draft.medicines[0].id, instructions: 'Example update' }],
  })
  expect(edited.status).toBe(200)
  expect(edited.body.medicines[0]).toMatchObject({
    route: 'Oral', quantity: '30 tablets', instructions: 'Example update',
  })
})

describe('clinical documents', () => {
  it('moves draft -> finalised -> signed and rejects shortcuts', async () => {
    const { api, doctor, share } = await setup()
    const s = await share()
    const d = (
      await api('post', `/doctor/shares/${s.id}/clinical-documents`, doctor, {
        kind: 'certificate',
        title: 'Medical certificate',
        body: 'Advised rest for three days.',
      })
    ).body
    expect((await api('post', `/doctor/clinical-documents/${d.id}/sign`, doctor)).status).toBe(409)
    expect(
      (await api('post', `/doctor/clinical-documents/${d.id}/finalise`, doctor)).body.status,
    ).toBe('finalised')
    expect((await api('post', `/doctor/clinical-documents/${d.id}/sign`, doctor)).body.status).toBe(
      'signed',
    )
    expect(
      (await api('patch', `/doctor/clinical-documents/${d.id}`, doctor, { title: 'x' })).status,
    ).toBe(409)
  })
})

describe('dashboard and audit', () => {
  it('counts from real records and records every action in order', async () => {
    const { api, doctor, share, rx, rxBody, cbc } = await setup()
    const s = await share({ documentIds: [rx, cbc] })
    await api('get', `/doctor/shares/${s.id}`, doctor)
    await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor)
    const c = (
      await api('post', `/doctor/shares/${s.id}/consultations`, doctor, { complaint: 'x' })
    ).body
    await api('post', `/doctor/consultations/${c.id}/finalise`, doctor)
    const d = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, rxBody())).body
    const draftOnly = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, rxBody()))
      .body
    await api('post', `/doctor/prescriptions/${d.id}/finalise`, doctor)
    await api('post', `/doctor/prescriptions/${d.id}/sign`, doctor)
    await api('post', `/doctor/prescriptions/${draftOnly.id}/finalise`, doctor)
    await api('post', `/doctor/prescriptions/${draftOnly.id}/cancel`, doctor, { reason: 'dup' })
    const lab = (
      await api('post', `/doctor/shares/${s.id}/lab-orders`, doctor, { tests: [{ name: 'CBC' }] })
    ).body
    await api('post', `/doctor/lab-orders/${lab.id}/issue`, doctor)
    await api('post', `/doctor/shares/${s.id}/follow-ups`, doctor, {
      dueDate: '2026-06-15',
      reason: 'Review',
    })

    const dash = (await api('get', '/doctor/dashboard', doctor)).body
    expect(dash.doctor.verification).toMatchObject({ status: 'demoVerified', synthetic: true })
    expect(dash.counts).toMatchObject({
      todaysConsultations: 1,
      patientsAccessed: 1,
      pendingDraftPrescriptions: 0,
      upcomingFollowUps: 1,
      openLabOrders: 1,
      activeShares: 1,
    })
    expect(dash.recentActivity).toHaveLength(8)

    const types = (await api('get', '/doctor/audit', doctor)).body.map((e) => e.type)
    for (const t of [
      'recordOpened',
      'documentAccessed',
      'consultationCreated',
      'consultationFinalised',
      'prescriptionDrafted',
      'prescriptionFinalised',
      'prescriptionSigned',
      'prescriptionCancelled',
      'labOrderDrafted',
      'labOrderIssued',
      'followUpCreated',
    ]) {
      expect(types).toContain(t)
    }
    const filtered = (await api('get', '/doctor/audit?type=prescriptionSigned', doctor)).body
    expect(filtered).toHaveLength(1)
  })

  it('keeps audit trails private to each doctor', async () => {
    const { api, doctor, doctor2, share } = await setup()
    const s = await share()
    await api('get', `/doctor/shares/${s.id}`, doctor)
    expect((await api('get', '/doctor/audit', doctor2)).body).toEqual([])
  })

  it('lists patients with their access state and stores profile details', async () => {
    const { api, doctor, patient, share } = await setup()
    const s = await share()
    const list = (await api('get', '/doctor/patients', doctor)).body
    expect(list).toEqual([
      expect.objectContaining({ patientName: 'Asha Patil', status: 'active', activeShareId: s.id }),
    ])
    await api('post', `/shares/${s.id}/revoke`, patient)
    expect((await api('get', '/doctor/patients', doctor)).body[0]).toMatchObject({
      status: 'revoked',
      activeShareId: null,
    })
    const prof = await api('put', '/doctor/profile', doctor, { specialty: 'Physician' })
    expect(prof.body).toMatchObject({
      specialty: 'Physician',
      registrationNumber: 'MH-12345',
      verification: { status: 'demoVerified', synthetic: true },
    })
  })
})

describe('medicine review', () => {
  it('needs an open session and the permission, and never reads another share', async () => {
    const { api, doctor, doctor2, patient, share } = await setup()
    const a = await share()
    const ok = await api('post', `/doctor/shares/${a.id}/medicine-review`, doctor, {
      medicine: 'Metformin',
      diagnosis: 'type 2 diabetes',
    })
    expect(ok.status).toBe(200)
    expect(ok.body.verified).toBe(true)
    expect(JSON.stringify(ok.body)).not.toMatch(/safe/i)
    const other = await api('post', `/doctor/shares/${a.id}/medicine-review`, doctor2, {
      medicine: 'Metformin',
    })
    expect(other.status).toBe(404)
    const search = await api('get', '/doctor/medicines?q=metf', doctor)
    expect(search.body[0].generic).toBe('Metformin')
    expect((await api('get', '/doctor/medicines?q=metf', patient)).status).toBe(403)
    await api('post', `/shares/${a.id}/revoke`, patient)
    const gone = await api('post', `/doctor/shares/${a.id}/medicine-review`, doctor, {
      medicine: 'Metformin',
    })
    expect([gone.status, gone.body.code]).toEqual([410, 'REVOKED'])
  })
})

describe('prescription PDF', () => {
  it('is available to the patient only once signed, and to nobody else', async () => {
    const { api, doctor, doctor2, patient, other, share, rxBody } = await setup()
    const s = await share()
    const rx = (await api('post', `/doctor/shares/${s.id}/prescriptions`, doctor, rxBody())).body
    expect((await api('get', `/patient/prescriptions/${rx.id}/pdf`, patient)).status).toBe(404)
    await api('post', `/doctor/prescriptions/${rx.id}/finalise`, doctor)
    await api('post', `/doctor/prescriptions/${rx.id}/sign`, doctor)

    const mine = await api('get', `/patient/prescriptions/${rx.id}/pdf`, patient)
    expect(mine.status).toBe(200)
    expect(mine.headers['content-type']).toMatch(/application\/pdf/)
    expect(mine.headers['cache-control']).toBe('no-store')
    expect((await api('get', `/doctor/prescriptions/${rx.id}/pdf`, doctor)).status).toBe(200)
    expect((await api('get', `/patient/prescriptions/${rx.id}/pdf`, other)).status).toBe(404)
    expect((await api('get', `/doctor/prescriptions/${rx.id}/pdf`, doctor2)).status).toBe(404)
  })
})
