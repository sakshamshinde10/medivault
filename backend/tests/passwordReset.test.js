import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { hashPassword } from '../src/lib/password.js'
import { hashToken } from '../src/lib/tokens.js'
import { User } from '../src/modules/auth/user.model.js'
import { ViewSession } from '../src/modules/sharing/session.model.js'
import { buildApp, clearDb, cookieValue, patientBody, useTestDb } from './helpers.js'

let cleanup
beforeAll(async () => { cleanup = await useTestDb() })
afterAll(async () => cleanup?.())
beforeEach(clearDb)

const newPassword = 'ReplacementPass42!'
const sampleIp = '192.0.2.10'
const fixtures = () => {
  const clock = { time: Date.now() }
  const deliveries = []
  const app = buildApp({
    RESEND_API_KEY: 'synthetic-test-key',
    PASSWORD_RESET_FROM: 'MedPass <recovery@example.test>',
    PASSWORD_RESET_FRONTEND_URL: 'https://medpass.example.test',
    CORS_ORIGINS: 'https://medpass.example.test',
  }, {
    resetClock: () => clock.time,
    resetMailer: (mail) => { deliveries.push(mail) },
  })
  const post = (path, body, ip = sampleIp) => request(app).post('/api/v1/auth/' + path).set('X-Forwarded-For', ip).send(body)
  const register = (over) => post('register', patientBody(over))
  const forgot = (email, ip) => post('forgot-password', { email }, ip)
  const tokenOf = (entry) => new URLSearchParams(new URL(entry.link).hash.slice(1)).get('token')
  const complete = (token, password = newPassword) => post('reset-password', { token, password, confirmPassword: password })
  return { app, clock, deliveries, post, register, forgot, tokenOf, complete }
}

describe('password policy', () => {
  it.each(['Ab1!', 'lowercase42!', 'UPPERCASE42!', 'NoDigits!', 'NoSpecial42', 'Aa1!' + 'अ'.repeat(25), 'Password123!'])(
    'rejects a password that fails a policy rule',
    async (password) => {
      const { register } = fixtures()
      expect((await register({ password, confirmPassword: password })).status).toBe(422)
      expect(await User.countDocuments()).toBe(0)
    },
  )

  it('requires confirmation and still authenticates an existing legacy password', async () => {
    const { register, post } = fixtures()
    expect((await register({ confirmPassword: 'MismatchPass42!' })).status).toBe(422)
    const account = await register()
    expect(account.status).toBe(201)
    const legacy = 'OldLegacy42'
    await User.updateOne({ _id: account.body.user.id }, { passwordHash: await hashPassword(legacy, 4) })
    expect((await post('login', { phoneNumber: account.body.user.phoneNumber, password: legacy })).status).toBe(200)
  })
})

describe('password recovery', () => {
  it('returns identical acknowledgements, stores a hash, and applies a per-address cooldown', async () => {
    const { app, deliveries, forgot, register, tokenOf, clock } = fixtures()
    const account = await register()
    const known = await forgot(' ASHA@EXAMPLE.TEST ')
    const unknown = await forgot('unknown@example.test')
    expect([known.status, unknown.status]).toEqual([202, 202])
    expect(known.body).toEqual(unknown.body)
    await forgot('asha@example.test', '192.0.2.11')
    await app.locals.passwordReset.settled()
    expect(deliveries).toHaveLength(1)
    const link = new URL(deliveries[0].link)
    expect(link.href).toMatch(/^https:\/\/medpass\.example\.test\/reset-password#/)
    expect(link.search).toBe('')
    const token = tokenOf(deliveries[0])
    const row = await User.collection.findOne({ _id: account.body.user.id })
    expect(row.resetTokenHash).toBe(hashToken(token))
    expect(+row.resetExpiresAt).toBe(clock.time + 15 * 60_000)
    expect(JSON.stringify(row)).not.toContain(token)
  })

  it('replaces old links, rejects expired links and throttles repeated requests', async () => {
    const { app, register, forgot, complete, tokenOf, clock, deliveries, post } = fixtures()
    await register()
    await forgot('asha@example.test')
    await app.locals.passwordReset.settled()
    const first = tokenOf(deliveries[0])
    clock.time += 60_001
    await forgot('asha@example.test')
    await app.locals.passwordReset.settled()
    const second = tokenOf(deliveries[1])
    expect((await post('reset-password/check', { token: first })).body.code).toBe('RESET_INVALID')
    clock.time += 15 * 60_000
    expect((await complete(second)).body.code).toBe('RESET_INVALID')
    for (let i = 0; i < 12; i++) expect((await forgot('unknown@example.test')).status).toBe(202)
    expect((await forgot('unknown@example.test')).status).toBe(429)
  })

  it('consumes the link exactly once and revokes both auth and viewing sessions', async () => {
    const { app, register, forgot, post, deliveries, tokenOf, complete } = fixtures()
    const account = await register({ role: 'doctor', registrationNumber: 'RESET-DOCTOR' })
    expect(account.status).toBe(201)
    const doctorId = account.body.user.id
    const viewingToken = 'synthetic-view-session-token'
    const session = await ViewSession.create({
      doctorId, patientId: 'synthetic-patient', shareId: 'synthetic-share', tokenHash: hashToken(viewingToken),
      createdAt: new Date(), expiresAt: new Date(Date.now() + 900_000), lastActiveAt: new Date(),
    })
    await forgot('asha@example.test')
    await app.locals.passwordReset.settled()
    const token = tokenOf(deliveries[0])
    expect((await post('reset-password/check', { token })).status).toBe(200)
    const reset = await Promise.all([complete(token), complete(token)])
    expect(reset.map(({ status }) => status).sort()).toEqual([200, 400])
    expect((await ViewSession.findById(session._id)).status).toBe('revoked')
    const prior = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer ' + account.body.token)
    expect(prior.body.code).toBe('AUTH_REVOKED')
    const refresh = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieValue(account))
    expect(refresh.status).toBe(401)
    const login = await post('login', { phoneNumber: account.body.user.phoneNumber, password: newPassword })
    expect(login.status).toBe(200)
    expect((await post('login', { phoneNumber: account.body.user.phoneNumber, password: patientBody().password })).status).toBe(401)
    const viewing = await request(app).get('/api/v1/doctor/sessions/' + session._id)
      .set('Authorization', 'Bearer ' + login.body.token).set('X-Viewing-Session', viewingToken)
    expect(viewing.status).toBe(401)
  })
})
