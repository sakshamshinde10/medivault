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
  const clock = { t: new Date() }
  const extractor = fakeExtractor(bySeed({ rx: rxRaw('500 mg'), dis: dischargeRaw('250 mg') }))
  const app = buildApp({}, { extractor, storage: createLocalStorage(dir), now: () => clock.t })
  const register = async (body) => {
    const res = await request(app).post('/api/v1/auth/register').send(body)
    return { Authorization: `Bearer ${res.body.token}` }
  }
  const patient = await register(patientBody())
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
    const storedShare = await Share.collection.findOne({ _id: s.id })
    expect(storedShare.codeHash).toMatch(/^[0-9a-f]{64}$/)
    expect(storedShare.encryptedCode).toMatch(/^__enc1:/)
    expect(JSON.stringify(storedShare)).not.toContain(s.code)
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
  it('closes for good and needs explicit patient approval to recover the same code', async () => {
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
    expect((await api('get', '/shares', patient)).body[0]).toMatchObject({
      status: 'consumed', sessionStatus: 'closed', canReactivate: true,
    })
    expect((await open(doctor, s.code)).body.code).toBe('CODE_USED')
    expect((await api('post', `/shares/${s.id}/reactivate`, patient)).body).toMatchObject({
      status: 'reactivated', code: s.code,
    })

    const reopened = await open(doctor, s.code)
    expect(reopened.status).toBe(201)
    expect(reopened.body.token).not.toBe(body.token)
    expect((await api('get', `/doctor/shares/${s.id}`, doctor).set(h)).status).toBe(410)
    expect(
      (await api('get', `/doctor/shares/${s.id}`, doctor).set(view(reopened.body.token))).status,
    ).toBe(200)
    expect(await log()).toEqual(expect.arrayContaining(['sessionClosed', 'codeReactivated', 'reactivatedCodeRedeemed']))
  })

  it('allows one concurrent redemption, then replaces only for the same doctor on recovery', async () => {
    const { share, open, doctor, doctor2, api, view, patient, clock } = await setup()
    const s = await share()
    const attempts = await Promise.all([open(doctor, s.code), open(doctor2, s.code)])
    expect(attempts.map((r) => r.status).sort()).toEqual([201, 410])
    const winner = attempts[0].status === 201 ? doctor : doctor2
    const other = winner === doctor ? doctor2 : doctor
    const first = attempts.find((r) => r.status === 201).body
    expect(await ViewSession.countDocuments({ shareId: s.id, status: 'active' })).toBe(1)
    expect((await open(winner, s.code)).body.code).toBe('CODE_USED')
    expect((await api('get', `/doctor/shares/${s.id}`, winner).set(view(first.token))).status).toBe(200)
    const recoveryEnd = new Date(+clock.t + 10 * MIN).toISOString()
    clock.t = new Date(+clock.t + 5 * MIN)
    const readShare = () => api('get', '/shares', patient)
    const reactivate = () => api('post', `/shares/${s.id}/reactivate`, patient)
    expect((await readShare()).body[0]).toMatchObject({ recoveryExpiresAt: recoveryEnd, status: 'consumed' })
    const recovery = await Promise.all([reactivate(), reactivate()])
    expect(recovery.map((r) => r.status).sort()).toEqual([200, 410])
    expect((await readShare()).body[0]).toMatchObject({ recoveryExpiresAt: recoveryEnd, status: 'reactivated' })
    expect((await open(other, s.code)).status).toBe(404)
    const replacement = await open(winner, s.code)
    expect(replacement.status).toBe(201)
    expect(replacement.body.session.expiresAt).toBe(first.session.expiresAt)
    expect((await api('get', `/doctor/shares/${s.id}`, winner).set(view(first.token))).body.code).toBe('SESSION_ENDED')
    expect(await ViewSession.countDocuments({ shareId: s.id, status: 'active' })).toBe(1)
    expect((await reactivate()).body.code).toBe('RECOVERY_UNAVAILABLE')
    expect((await open(winner, s.code)).body.code).toBe('CODE_USED')
  })

  it('rejects reactivation after ten minutes and after revocation', async () => {
    const { share, open, doctor, api, patient, clock } = await setup()
    const timed = await share()
    const revoked = await share()
    expect((await open(doctor, timed.code)).status).toBe(201)
    expect((await open(doctor, revoked.code)).status).toBe(201)
    const reactivate = (id) => api('post', `/shares/${id}/reactivate`, patient)
    expect((await reactivate(revoked.id)).status).toBe(200)
    expect((await api('post', `/shares/${revoked.id}/revoke`, patient)).body.canReactivate).toBe(false)
    expect((await reactivate(revoked.id)).body.code).toBe('RECOVERY_UNAVAILABLE')
    expect((await open(doctor, revoked.code)).body.code).toBe('REVOKED')
    clock.t = new Date(+clock.t + 10 * MIN)
    expect((await reactivate(timed.id)).body.code).toBe('RECOVERY_UNAVAILABLE')
  })

  it('migrates existing codes without unlocking used or revoked legacy shares', async () => {
    const { share, open, doctor, api, patient, clock } = await setup()
    const used = await share()
    const revoked = await share()
    await Share.collection.updateOne({ _id: used.id }, {
      $set: { code: used.code, grants: [{ doctorId: 'legacy_doctor', doctorName: 'Legacy Doctor', at: clock.t }] },
      $unset: { encryptedCode: '', codeHash: '' },
    })
    await Share.collection.updateOne({ _id: revoked.id }, {
      $set: { code: revoked.code, revokedAt: clock.t }, $unset: { encryptedCode: '', codeHash: '' },
    })
    const listed = (await api('get', '/shares', patient)).body
    expect(listed.find((entry) => entry.id === used.id)).toMatchObject({ status: 'consumed', canReactivate: false })
    expect(listed.find((entry) => entry.id === revoked.id).status).toBe('revoked')
    expect((await Share.collection.findOne({ _id: used.id })).code).not.toBe(used.code)
    expect((await open(doctor, used.code)).body.code).toBe('CODE_USED')
    expect((await open(doctor, revoked.code)).body.code).toBe('REVOKED')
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

  it('keeps the original 15-minute deadline through activity, status and reads', async () => {
    const { share, open, doctor, api, view, clock, log } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code, 'code')
    const h = view(body.token)
    const path = '/doctor/sessions/' + body.session.id
    const deadline = +clock.t + 15 * MIN
    expect(Date.parse(body.session.expiresAt)).toBe(deadline)
    clock.t = new Date(deadline - 1000)
    expect((await api('post', path + '/activity', doctor).set(h)).body.expiresAt).toBe(
      body.session.expiresAt,
    )
    expect((await api('get', path, doctor).set(h)).body.expiresAt).toBe(body.session.expiresAt)
    expect((await api('get', '/doctor/shares/' + s.id, doctor).set(h)).status).toBe(200)
    clock.t = new Date(deadline)
    const last = await api('get', '/doctor/shares/' + s.id, doctor).set(h)
    expect([last.status, last.body.code]).toEqual([410, 'SESSION_EXPIRED'])
    expect((await api('get', path, doctor).set(h)).status).toBe(410)
    expect(await log()).toContain('sessionExpired')
  })

  it('preserves the session across clinical work and a new app instance', async () => {
    const { share, open, doctor, api, view, clock, rx } = await setup()
    const s = await share()
    const { body } = await open(doctor, s.code, 'code')
    const headers = view(body.token)
    const base = '/doctor/shares/' + s.id
    for (const path of ['/overview', '/documents/' + rx, '/overview']) {
      clock.t = new Date(+clock.t + MIN)
      expect((await api('get', base + path, doctor).set(headers)).status).toBe(200)
    }
    expect(
      (await api('post', base + '/consultations', doctor, { complaint: 'Follow up' }).set(headers))
        .status,
    ).toBe(201)
    expect(
      (
        await api('post', base + '/prescriptions', doctor, {
          medicines: [{ name: 'Test', dose: '1', frequency: 'once', duration: '1 day' }],
        }).set(headers)
      ).status,
    ).toBe(201)
    const restarted = buildApp({}, { now: () => clock.t })
    const status = await request(restarted)
      .get('/api/v1/doctor/sessions/' + body.session.id)
      .set(doctor)
      .set(headers)
    expect(status.body.expiresAt).toBe(body.session.expiresAt)
    expect(status.body.createdAt).toBe(body.session.createdAt)
    expect(await ViewSession.countDocuments()).toBe(1)
  })

  it('caps viewing at the earlier share deadline', async () => {
    const { share, open, doctor, clock } = await setup()
    const s = await share({ expiresInHours: 1 })
    clock.t = new Date(+clock.t + 55 * MIN)
    expect((await open(doctor, s.code)).body.session.expiresAt).toBe(s.expiresAt)
  })
})

describe('doctor QR', () => {
  it('verifies without granting, binds both parties and consumes approval once', async () => {
    const { patient, doctor, doctor2, api, rx, dis, view } = await setup()
    const { body: q } = await api('post', '/doctor/qr', doctor)
    expect(q.token).toHaveLength(43)
    const poll = '/doctor/qr/' + q.id + '/poll'
    const body = { token: q.token, documentIds: [rx], expiresInHours: 1, includeTimeline: true }
    expect((await api('post', '/qr/verify', patient, body)).body.doctorName).toBe(
      'Dr. Rohan Kulkarni',
    )
    expect((await api('post', poll, doctor)).body.state).toBe('waiting')
    expect(await Share.countDocuments()).toBe(0)
    expect((await api('post', '/qr/approve', doctor, body)).status).toBe(403)
    expect(
      (await api('post', '/qr/approve', patient, { ...body, documentIds: ['unknown'] })).status,
    ).toBe(422)
    const approvals = await Promise.all([1, 2].map(() => api('post', '/qr/approve', patient, body)))
    expect(approvals.map((a) => a.status).sort()).toEqual([201, 410])
    expect((await api('post', poll, doctor2)).status).toBe(404)
    const polls = await Promise.all([1, 2].map(() => api('post', poll, doctor)))
    expect(polls.map((a) => a.status).sort()).toEqual([200, 410])
    const { session, token } = polls.find((p) => p.status === 200).body
    expect(session).toMatchObject({ method: 'qr', documentCount: 1 })
    expect(await ViewSession.countDocuments()).toBe(1)
    expect(await Share.countDocuments()).toBe(1)
    expect((await api('post', '/qr/verify', patient, body)).status).toBe(410)
    const path = '/doctor/shares/' + session.shareId
    expect((await api('get', path, doctor2).set(view(token))).status).not.toBe(200)
    const shared = (await api('get', path, doctor).set(view(token))).body
    expect(shared.documents.map((d) => d.id)).toEqual([rx])
    expect(JSON.stringify(shared.flags)).not.toContain(dis)
    expect((await api('get', '/shares', patient)).body[0].code).toBeNull()
    expect((await api('get', path + '/documents/' + dis, doctor).set(view(token))).status).not.toBe(
      200,
    )
    await api('post', '/shares/' + session.shareId + '/revoke', patient)
    expect((await api('get', path, doctor).set(view(token))).status).toBe(410)
  })

  it('rejects closed, declined and expired requests', async () => {
    const { patient, doctor, api, rx, clock } = await setup()
    for (const action of ['close', 'decline', 'expire']) {
      const { body: q } = await api('post', '/doctor/qr', doctor)
      const path = '/doctor/qr/' + q.id
      const body = { token: q.token, documentIds: [rx], expiresInHours: 1 }
      if (action === 'close') await api('delete', path, doctor)
      if (action === 'decline') {
        await api('post', '/qr/decline', patient, body)
        expect((await api('post', path + '/poll', doctor)).body.state).toBe('declined')
      }
      if (action === 'expire') clock.t = new Date(+clock.t + 3 * MIN)
      expect((await api('post', '/qr/approve', patient, body)).status).toBe(410)
    }
    expect(await Share.countDocuments()).toBe(0)
  })
})
