import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createLocalStorage } from '../src/lib/storage.js'
import { buildApp, clearDb, patientBody, useTestDb, viewingApi } from './helpers.js'
import { bySeed, dischargeRaw, fakeExtractor, pdfBytes, rxRaw } from './documents.helpers.js'

let cleanup
let dir
beforeAll(async () => {
  cleanup = await useTestDb()
  dir = await mkdtemp(path.join(os.tmpdir(), 'mv-share-'))
})
afterAll(async () => {
  await cleanup()
  await rm(dir, { recursive: true, force: true })
})
beforeEach(clearDb)

const HOUR = 3_600_000

async function setup() {
  const clock = { t: new Date('2026-06-01T10:00:00Z') }
  const extractor = fakeExtractor(bySeed({ rx: rxRaw('500 mg'), dis: dischargeRaw('250 mg') }))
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
  const add = async (seed, headers = patient) => {
    const res = await request(app)
      .post('/api/v1/documents')
      .set(headers)
      .attach('file', pdfBytes(seed), `${seed}.pdf`)
    await app.locals.queue.idle()
    return res.body.documentId
  }
  const rx = await add('rx')
  const dis = await add('dis')
  const api = viewingApi(app)
  const share = async (over = {}) =>
    (
      await api('post', '/shares', patient, {
        documentIds: [rx, dis],
        expiresInHours: 24,
        includeTimeline: true,
        ...over,
      })
    ).body
  return { app, clock, patient, other, doctor, doctor2, rx, dis, api, share, add }
}

describe('creating shares', () => {
  it('creates a readable code, a future expiry and lists it for the patient', async () => {
    const { api, patient, rx, dis, share } = await setup()
    const s = await share()
    expect(s.code).toMatch(/^MV-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    expect(s).toMatchObject({ status: 'active', includeTimeline: true, viewers: [] })
    expect(new Date(s.expiresAt) - new Date(s.createdAt)).toBe(24 * HOUR)
    expect(s.documents.map((d) => d.id).sort()).toEqual([rx, dis].sort())
    expect(s.documents[0].title).toBeTruthy()
    expect((await api('get', '/shares', patient)).body).toHaveLength(1)
  })

  it('validates documents and duration', async () => {
    const { api, patient, share, rx } = await setup()
    expect(
      (await api('post', '/shares', patient, { documentIds: [], expiresInHours: 24 })).status,
    ).toBe(422)
    for (const expiresInHours of [0, 721, 1.5, '24']) {
      expect(
        (await api('post', '/shares', patient, { documentIds: [rx], expiresInHours })).status,
      ).toBe(422)
    }
    expect((await share({ documentIds: ['doc_nope'] })).code).toBe('VALIDATION')
  })

  it('cannot share another patient’s documents', async () => {
    const { api, other, rx } = await setup()
    const res = await api('post', '/shares', other, { documentIds: [rx], expiresInHours: 24 })
    expect(res.status).toBe(422)
  })

  it('keeps shares private to their patient', async () => {
    const { api, other, share } = await setup()
    const s = await share()
    expect((await api('get', '/shares', other)).body).toEqual([])
    expect((await api('post', `/shares/${s.id}/revoke`, other)).status).toBe(404)
  })
})

describe('redeeming and viewing', () => {
  it('lets a doctor redeem a code (any case, spaces) and see exactly the shared records', async () => {
    const { api, doctor, patient, share, rx, add } = await setup()
    const extra = await add('rx2').catch(() => null)
    void extra
    const s = await share({ documentIds: [rx], includeTimeline: false })
    const redeemed = await api('post', '/doctor/redeem', doctor, {
      code: `  ${s.code.toLowerCase()} `,
    })
    expect(redeemed.body).toMatchObject({ shareId: s.id, session: { shareId: s.id, status: 'active' } })

    const list = (await api('get', '/doctor/shares', doctor)).body
    expect(list).toEqual([
      expect.objectContaining({
        id: s.id,
        patientName: 'Asha Patil',
        status: 'active',
        documentCount: 1,
      }),
    ])

    const open = (await api('get', `/doctor/shares/${s.id}`, doctor)).body
    expect(open).toMatchObject({
      id: s.id,
      patientName: 'Asha Patil',
      includeTimeline: false,
      flags: null,
    })
    expect(open.documents.map((d) => d.id)).toEqual([rx])
    expect((await api('get', '/shares', patient)).body[0].viewers).toEqual(['Dr. Rohan Kulkarni'])
  })

  it('includes flags only when the patient chose to share the timeline', async () => {
    const { api, doctor, share } = await setup()
    const s = await share({ includeTimeline: true })
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    const open = (await api('get', `/doctor/shares/${s.id}`, doctor)).body
    expect(open.flags.conflicts).toEqual([expect.objectContaining({ subject: 'Metformin' })])
    expect(Array.isArray(open.flags.gaps)).toBe(true)
  })

  it('opens a shared document without rejected fields, and refuses one outside the share', async () => {
    const { app, api, doctor, patient, share, rx, dis } = await setup()
    const s = await share({ documentIds: [rx] })
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    await request(app)
      .patch(`/api/v1/documents/${rx}/fields/f1`)
      .set(patient)
      .send({ action: 'reject' })
    const doc = (await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor)).body
    expect(doc.fields.map((f) => f.id)).not.toContain('f1')
    expect(doc.sourceText.length).toBeGreaterThan(1)
    expect(JSON.stringify(doc)).not.toMatch(/fileKey|sha256|patientId/)
    const outside = await api('get', `/doctor/shares/${s.id}/documents/${dis}`, doctor)
    expect(outside.status).toBe(403)
  })

  it('rejects unknown codes the same way every time', async () => {
    const { api, doctor } = await setup()
    for (const code of ['MV-AAAA-BBBB', 'nonsense', 'MV-2222-3333']) {
      const res = await api('post', '/doctor/redeem', doctor, { code })
      expect([res.status, res.body.code]).toEqual([404, 'INVALID_CODE'])
    }
  })

  it('hides a share from doctors who did not redeem it', async () => {
    const { api, doctor, doctor2, share, rx } = await setup()
    const s = await share()
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    expect((await api('get', `/doctor/shares/${s.id}`, doctor2)).status).toBe(404)
    expect((await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor2)).status).toBe(404)
    expect((await api('get', '/doctor/shares', doctor2)).body).toEqual([])
  })

  it('keeps patient and doctor areas separate', async () => {
    const { api, patient, doctor, share } = await setup()
    const s = await share()
    expect((await api('get', '/shares', doctor)).status).toBe(403)
    expect((await api('post', '/shares', doctor, {})).status).toBe(403)
    expect((await api('get', '/access-log', doctor)).status).toBe(403)
    expect((await api('get', '/doctor/shares', patient)).status).toBe(403)
    expect((await api('post', '/doctor/redeem', patient, { code: s.code })).status).toBe(403)
    expect((await api('get', '/doctor/shares', {})).status).toBe(401)
  })
})

describe('time limits and revocation', () => {
  it('stops working the moment the share expires, and says so', async () => {
    const { api, doctor, patient, clock, share, rx } = await setup()
    const s = await share({ expiresInHours: 2 })
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    clock.t = new Date(clock.t.getTime() + 14 * 60_000)
    expect((await api('get', `/doctor/shares/${s.id}`, doctor)).status).toBe(200)
    clock.t = new Date(clock.t.getTime() + 60_000)
    expect((await api('get', `/doctor/shares/${s.id}`, doctor)).body.code).toBe('SESSION_EXPIRED')
    clock.t = new Date(s.expiresAt)
    for (const url of [`/doctor/shares/${s.id}`, `/doctor/shares/${s.id}/documents/${rx}`]) {
      const res = await api('get', url, doctor)
      expect([res.status, res.body.code]).toEqual([410, 'EXPIRED'])
    }
    expect((await api('get', '/doctor/shares', doctor)).body[0].status).toBe('expired')
    expect((await api('get', '/shares', patient)).body[0].status).toBe('expired')
  })

  it('refuses a new redemption after expiry', async () => {
    const { api, doctor, clock, share } = await setup()
    const s = await share({ expiresInHours: 1 })
    clock.t = new Date(clock.t.getTime() + 2 * HOUR)
    const res = await api('post', '/doctor/redeem', doctor, { code: s.code })
    expect([res.status, res.body.code]).toEqual([410, 'EXPIRED'])
  })

  it('revokes at once, for every open page, and revoking twice is harmless', async () => {
    const { api, doctor, patient, share, rx } = await setup()
    const s = await share()
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    expect((await api('get', `/doctor/shares/${s.id}`, doctor)).status).toBe(200)
    const revoked = await api('post', `/shares/${s.id}/revoke`, patient)
    expect(revoked.body).toMatchObject({ status: 'revoked' })
    expect(revoked.body.revokedAt).toBeTruthy()
    for (const url of [`/doctor/shares/${s.id}`, `/doctor/shares/${s.id}/documents/${rx}`]) {
      const res = await api('get', url, doctor)
      expect([res.status, res.body.code]).toEqual([410, 'REVOKED'])
    }
    const again = await api('post', `/shares/${s.id}/revoke`, patient)
    expect(again.body.revokedAt).toBe(revoked.body.revokedAt)
    expect((await api('post', '/doctor/redeem', doctor, { code: s.code })).body.code).toBe(
      'REVOKED',
    )
  })

  it('stops showing a deleted document to the doctor', async () => {
    const { app, api, doctor, patient, share, rx } = await setup()
    const s = await share()
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    await request(app).delete(`/api/v1/documents/${rx}`).set(patient)
    expect((await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor)).status).toBe(404)
    expect(
      (await api('get', `/doctor/shares/${s.id}`, doctor)).body.documents.map((d) => d.id),
    ).not.toContain(rx)
  })
})

describe('access log', () => {
  it('records who did what without logging the share code or document title', async () => {
    const { api, doctor, patient, share, rx } = await setup()
    const s = await share()
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    await api('post', '/doctor/redeem', doctor, { code: s.code }) // second time: not logged again
    await api('get', `/doctor/shares/${s.id}`, doctor)
    await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor)
    await api('post', `/shares/${s.id}/revoke`, patient)
    const log = (await api('get', '/access-log', patient)).body
    expect(log.map((e) => e.type)).toEqual(
      expect.arrayContaining(['created', 'opened', 'redeemed', 'codeConsumed', 'accessGranted', 'revoked', 'viewedDocument']),
    )
    expect(JSON.stringify(log)).not.toContain(s.code)
    expect(log.find((e) => e.type === 'redeemed').actor).toBe('Dr. Rohan Kulkarni')
    expect(log.find((e) => e.type === 'viewedDocument').documentTitle).toBeUndefined()
    expect(log.find((e) => e.type === 'created').actor).toBe('patient')
  })

  it('is private to the patient', async () => {
    const { api, other, share } = await setup()
    await share()
    expect((await api('get', '/access-log', other)).body).toEqual([])
  })

  it('does not log a refused view', async () => {
    const { api, doctor2, patient, share, rx } = await setup()
    const s = await share()
    await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor2)
    const log = (await api('get', '/access-log', patient)).body
    expect(log.map((e) => e.type)).toEqual(['created'])
  })
})
