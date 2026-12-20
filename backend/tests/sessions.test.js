import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createLocalStorage } from '../src/lib/storage.js'
import { Share } from '../src/modules/sharing/share.model.js'
import { ViewSession } from '../src/modules/sharing/session.model.js'
import { buildApp, clearDb, patientBody, useTestDb } from './helpers.js'
import { bySeed, dischargeRaw, fakeExtractor, pdfBytes, rxRaw } from './documents.helpers.js'

let cleanup
let dir
beforeAll(async () => {
  cleanup = await useTestDb()
  dir = await mkdtemp(path.join(os.tmpdir(), 'mv-sessions-'))
})
afterAll(async () => {
  await cleanup()
  await rm(dir, { recursive: true, force: true })
})
beforeEach(clearDb)

const MIN = 60_000

async function setup() {
  const clock = { t: new Date('2026-06-01T10:00:00Z') }
  const extractor = fakeExtractor(bySeed({ rx: rxRaw('500 mg'), dis: dischargeRaw('250 mg') }))
  const app = buildApp({}, { extractor, storage: createLocalStorage(dir), now: () => clock.t })
  const register = async (body) => {
    const res = await request(app).post('/api/v1/auth/register').send(body)
    return { Authorization: `Bearer ${res.body.token}` }
  }
  const patient = await register(patientBody())
  const doctor = await register({
    role: 'doctor',
    name: 'Dr. Rohan Kulkarni',
    email: 'dr@example.test',
    password: 'Passw0rdOK',
    registrationNumber: 'MH-12345',
  })
  const doctor2 = await register({
    role: 'doctor',
    name: 'Dr. Meera Rao',
    email: 'dr2@example.test',
    password: 'Passw0rdOK',
    registrationNumber: 'MH-67890',
  })
  const api = (method, url, headers, body) => {
    const r = request(app)[method](`/api/v1${url}`).set(headers)
    return body ? r.send(body) : r
  }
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
  const share = async (over = {}) =>
    (
      await api('post', '/shares', patient, {
        documentIds: [rx],
        expiresInHours: 24,
        includeTimeline: false,
        ...over,
      })
    ).body
  const open = async (who, code, method = 'qr') =>
    api('post', '/doctor/sessions', who, { code, method })
  const view = (token) => ({ 'X-Viewing-Session': token })
  const log = async () => (await api('get', '/access-log', patient)).body.map((e) => e.type)
  return { app, clock, patient, doctor, doctor2, api, rx, dis, share, open, view, log }
}

describe('opening a viewing session', () => {
  it('turns a valid code into a session and returns a credential once', async () => {
    const { share, open, doctor, view, api } = await setup()
    const s = await share()
    const res = await open(doctor, s.code)
    expect(res.status).toBe(201)
    expect(res.body.token).toHaveLength(43)
    expect(res.body.session).toMatchObject({
      shareId: s.id,
      patientName: 'Asha Patil',
      status: 'active',
      documentCount: 1,
    })
    expect(JSON.stringify(res.body.session)).not.toContain('patientId')
    const status = await api('get', `/doctor/sessions/${res.body.session.id}`, doctor).set(
      view(res.body.token),
    )
    expect(status.body.status).toBe('active')
  })

  it('stores only hashes of the session credential and the share code', async () => {
    const { share, open, doctor } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const stored = await ViewSession.findById(body.session.id)
    expect(stored.tokenHash).not.toBe(body.token)
    expect(JSON.stringify(stored)).not.toContain(body.token)
    expect((await Share.findById(s.id)).codeHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('refuses things that are not MediVault codes, and unknown ones', async () => {
    const { open, doctor, patient } = await setup()
    expect((await open(doctor, 'hello')).body.code).toBe('INVALID_CODE')
    expect((await open(doctor, 'MV-AAAA-BBBB')).status).toBe(404)
    expect((await open(patient, 'MV-AAAA-BBBB')).status).toBe(403)
  })

  it('refuses expired and revoked shares, and logs the failed attempt', async () => {
    const { share, open, doctor, clock, patient, api, log } = await setup()
    const expired = await share({ expiresInHours: 1 })
    const revoked = await share()
    await api('post', `/shares/${revoked.id}/revoke`, patient)
    clock.t = new Date(clock.t.getTime() + 2 * 60 * MIN)
    const a = await open(doctor, expired.code)
    const b = await open(doctor, revoked.code)
    expect([a.status, a.body.code]).toEqual([410, 'EXPIRED'])
    expect([b.status, b.body.code]).toEqual([410, 'REVOKED'])
    const entries = (await api('get', '/access-log', patient)).body
    const failed = entries.filter((e) => e.type === 'accessFailed')
    expect(failed.map((e) => e.reason).sort()).toEqual(['EXPIRED', 'REVOKED'])
    expect(await log()).not.toContain('accessGranted')
  })
})

describe('what a session allows', () => {
  it('needs the session for every read, even for a doctor who redeemed the code', async () => {
    const { share, doctor, api, rx } = await setup()
    const s = await share()
    await api('post', '/doctor/redeem', doctor, { code: s.code })
    for (const url of [
      `/doctor/shares/${s.id}`,
      `/doctor/shares/${s.id}/overview`,
      `/doctor/shares/${s.id}/documents/${rx}`,
    ]) {
      const res = await api('get', url, doctor)
      expect([res.status, res.body.code]).toEqual([403, 'SESSION_REQUIRED'])
    }
  })

  it('serves only the documents of its own share', async () => {
    const { share, open, doctor, api, view, rx, dis } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const h = view(body.token)
    const list = (await api('get', `/doctor/shares/${s.id}`, doctor).set(h)).body
    expect(list.documents.map((d) => d.id)).toEqual([rx])
    expect((await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor).set(h)).status).toBe(
      200,
    )
    expect(
      (await api('get', `/doctor/shares/${s.id}/documents/${dis}`, doctor).set(h)).status,
    ).toBe(403)
  })

  it('does not work for another share, another doctor, or a forged credential', async () => {
    const { share, open, doctor, doctor2, api, view } = await setup()
    const a = await share()
    const b = await share()
    const { body } = await open(doctor, a.code)
    await api('post', '/doctor/redeem', doctor, { code: b.code })
    const otherShare = await api('get', `/doctor/shares/${b.id}`, doctor).set(view(body.token))
    expect([otherShare.status, otherShare.body.code]).toEqual([403, 'SESSION_REQUIRED'])
    const stolen = await api('get', `/doctor/shares/${a.id}`, doctor2).set(view(body.token))
    expect(stolen.status).toBe(404)
    const forged = await api('get', `/doctor/shares/${a.id}`, doctor).set(view('x'.repeat(43)))
    expect([forged.status, forged.body.code]).toEqual([401, 'SESSION_REQUIRED'])
    expect(
      (await api('get', `/doctor/sessions/${body.session.id}`, doctor2).set(view(body.token)))
        .status,
    ).toBe(401)
  })

  it('streams the original file only inside a live session and only for shared documents', async () => {
    const { share, open, doctor, api, view, rx, dis } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const url = (d) => `/doctor/sessions/${body.session.id}/documents/${d}/file`
    const ok = await api('get', url(rx), doctor).set(view(body.token))
    expect(ok.status).toBe(200)
    expect(ok.headers['content-type']).toContain('pdf')
    expect(ok.headers['cache-control']).toContain('no-store')
    expect((await api('get', url(dis), doctor).set(view(body.token))).status).toBe(403)
    expect((await api('get', url(rx), doctor)).status).toBe(401)
  })
})

describe('ending a session', () => {
  it('closes for good, keeps the patient share, and needs a fresh code to reopen', async () => {
    const { share, open, doctor, api, view, patient, log } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const h = view(body.token)
    const closed = await api('post', `/doctor/sessions/${body.session.id}/close`, doctor).set(h)
    expect(closed.body.status).toBe('closed')
    const again = await api('post', `/doctor/sessions/${body.session.id}/close`, doctor).set(h)
    expect(again.status).toBe(200)

    const read = await api('get', `/doctor/shares/${s.id}`, doctor).set(h)
    expect([read.status, read.body.code]).toEqual([410, 'SESSION_ENDED'])
    expect((await api('get', '/shares', patient)).body[0].status).toBe('active')

    const reopened = await open(doctor, s.code)
    expect(reopened.status).toBe(201)
    expect(reopened.body.token).not.toBe(body.token)
    expect((await api('get', `/doctor/shares/${s.id}`, doctor).set(h)).status).toBe(410)
    expect(
      (await api('get', `/doctor/shares/${s.id}`, doctor).set(view(reopened.body.token))).status,
    ).toBe(200)
    expect(await log()).toEqual(expect.arrayContaining(['sessionClosed', 'qrScanned']))
  })

  it('replaces an earlier session when the doctor opens the same record again', async () => {
    const { share, open, doctor, api, view } = await setup()
    const s = await share()
    const first = (await open(doctor, s.code)).body
    await open(doctor, s.code)
    const res = await api('get', `/doctor/shares/${s.id}`, doctor).set(view(first.token))
    expect(res.body.code).toBe('SESSION_ENDED')
  })

  it('ends on the very next request after the patient revokes', async () => {
    const { share, open, doctor, api, view, patient } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const h = view(body.token)
    expect((await api('get', `/doctor/shares/${s.id}`, doctor).set(h)).status).toBe(200)
    await api('post', `/shares/${s.id}/revoke`, patient)
    const res = await api('get', `/doctor/shares/${s.id}`, doctor).set(h)
    expect([res.status, res.body.code]).toEqual([410, 'REVOKED'])
    expect((await ViewSession.findById(body.session.id)).status).toBe('revoked')
    expect((await open(doctor, s.code)).body.code).toBe('REVOKED')
  })

  it('ends when the share expires', async () => {
    const { share, open, doctor, api, view, clock } = await setup()
    const s = await share({ expiresInHours: 1 })
    const { body } = await open(doctor, s.code)
    clock.t = new Date(clock.t.getTime() + 61 * MIN)
    const res = await api('get', `/doctor/shares/${s.id}`, doctor).set(view(body.token))
    expect([res.status, res.body.code]).toEqual([410, 'EXPIRED'])
  })

  it('times out after inactivity, and activity keeps it alive', async () => {
    const { share, open, doctor, api, view, clock, log } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const h = view(body.token)
    for (let i = 0; i < 3; i++) {
      clock.t = new Date(clock.t.getTime() + 10 * MIN)
      expect(
        (await api('post', `/doctor/sessions/${body.session.id}/activity`, doctor).set(h)).status,
      ).toBe(200)
    }
    clock.t = new Date(clock.t.getTime() + 16 * MIN)
    const idle = await api('get', `/doctor/shares/${s.id}`, doctor).set(h)
    expect([idle.status, idle.body.code]).toEqual([410, 'SESSION_IDLE'])
    expect(await log()).toContain('sessionExpired')
  })

  it('never lasts longer than the maximum, even when active', async () => {
    const { share, open, doctor, api, view, clock } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code)
    const h = view(body.token)
    for (let i = 0; i < 5; i++) {
      clock.t = new Date(clock.t.getTime() + 10 * MIN)
      await api('post', `/doctor/sessions/${body.session.id}/activity`, doctor).set(h)
    }
    clock.t = new Date(clock.t.getTime() + 11 * MIN)
    const last = await api('post', `/doctor/sessions/${body.session.id}/activity`, doctor).set(h)
    expect([last.status, last.body.code]).toEqual([410, 'SESSION_EXPIRED'])
    const res = await api('get', `/doctor/shares/${s.id}`, doctor).set(h)
    expect(res.body.code).toBe('SESSION_ENDED')
  })
})

describe('audit for the patient', () => {
  it('shows scans, grants, document opens and closes without free-text detail', async () => {
    const { share, open, doctor, api, view, patient, rx } = await setup()
    const s = await share()
    const manual = await open(doctor, s.code, 'code')
    await api('get', `/doctor/shares/${s.id}/documents/${rx}`, doctor).set(view(manual.body.token))
    await api('post', `/doctor/sessions/${manual.body.session.id}/close`, doctor).set(
      view(manual.body.token),
    )
    const entries = (await api('get', '/access-log', patient)).body
    expect(entries.map((e) => e.type)).toEqual(
      expect.arrayContaining(['codeEntered', 'accessGranted', 'viewedDocument', 'sessionClosed']),
    )
    expect(JSON.stringify(entries)).not.toContain(manual.body.token)
  })
})
