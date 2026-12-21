import request from 'supertest'
import jwt from 'jsonwebtoken'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { RefreshSession } from '../src/modules/auth/refreshSession.model.js'
import { User } from '../src/modules/auth/user.model.js'
import {
  buildApp,
  clearDb,
  cookieOf,
  cookieValue,
  patientBody,
  testConfig,
  useTestDb,
} from './helpers.js'

let cleanup
let app
beforeAll(async () => {
  cleanup = await useTestDb()
  app = buildApp()
})
afterAll(() => cleanup())
beforeEach(clearDb)

const register = (over) =>
  request(app)
    .post('/api/v1/auth/register')
    .send(patientBody({ phoneNumber: '9876543210', ...over }))

describe('register', () => {
  it('creates an account, returns the public user and a token, sets an httpOnly cookie', async () => {
    const res = await register()
    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({
      name: 'Asha Patil',
      email: 'asha@example.test',
      role: 'patient',
    })
    expect(res.body.user.id).toMatch(/^usr_/)
    expect(res.body.user.passwordHash).toBeUndefined()
    expect(res.body.token).toBeTruthy()
    const cookie = cookieOf(res)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/)
  })

  it('stores a bcrypt hash, never the password', async () => {
    await register()
    const u = await User.findOne({ email: 'asha@example.test' }).select('+passwordHash')
    expect(u.passwordHash).toMatch(/^\$2[aby]\$/)
    expect(u.passwordHash).not.toContain('SyntheticPatient42!')
  })

  it('normalises email case and rejects duplicates with EMAIL_TAKEN', async () => {
    await register({ email: 'Asha@Example.Test' })
    const dup = await register({ email: 'asha@example.test', phoneNumber: '9876543211' })
    expect(dup.status).toBe(409)
    expect(dup.body.code).toBe('EMAIL_TAKEN')
  })

  it('validates input', async () => {
    const res = await register({ password: 'short', email: 'nope' })
    expect(res.status).toBe(422)
    expect(Object.keys(res.body.details)).toEqual(
      expect.arrayContaining(['body.password', 'body.email']),
    )
  })

  it('requires a registration number for doctors and ignores role-escalation fields', async () => {
    const missing = await register({ role: 'doctor' })
    expect(missing.status).toBe(422)
    const ok = await register({
      role: 'doctor',
      registrationNumber: 'MH-1',
      email: 'doc@example.test',
    })
    expect(ok.body.user).toMatchObject({ role: 'doctor', registrationNumber: 'MH-1' })
    const admin = await register({ role: 'admin', email: 'x@example.test' })
    expect(admin.status).toBe(422)
  })
})

describe('login', () => {
  beforeEach(async () => {
    await register()
  })

  it('signs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ phoneNumber: '+91 98765-43210', password: 'SyntheticPatient42!' })
    expect(res.status).toBe(200)
    expect(res.body.token).toBeTruthy()
  })

  it('gives the same error for a wrong password and an unknown phone number', async () => {
    const wrong = await request(app)
      .post('/api/v1/auth/login')
      .send({ phoneNumber: '9876543210', password: 'nope' })
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ phoneNumber: '9876543211', password: 'nope' })
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(wrong.body).toEqual(unknown.body)
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS')
  })

  it('does not accept operator objects as the password (NoSQL injection)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ phoneNumber: { $ne: '' }, password: { $ne: '' } })
    expect(res.status).toBe(422)
  })
})

describe('access tokens and /me', () => {
  it('returns the user for a valid token', async () => {
    const { body } = await register()
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${body.token}`)
    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('asha@example.test')
  })

  it('rejects missing, malformed and tampered tokens', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401)
    expect(
      (await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer junk')).status,
    ).toBe(401)
    const { body } = await register()
    const forged = jwt.sign({ role: 'doctor' }, 'another-secret-another-secret-123456', {
      subject: body.user.id,
    })
    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${forged}`)
    expect(res.status).toBe(401)
  })

  it('reports TOKEN_EXPIRED so the client can refresh silently', async () => {
    const { body } = await register()
    const old = jwt.sign({ role: 'patient' }, testConfig().auth.accessSecret, {
      subject: body.user.id,
      expiresIn: -10,
    })
    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${old}`)
    expect(res.status).toBe(401)
    expect(res.body.code).toBe('TOKEN_EXPIRED')
  })
})

describe('refresh rotation', () => {
  it('issues a new access token and rotates the cookie', async () => {
    const first = await register()
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieValue(first))
    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('asha@example.test')
    expect(res.body.token).toBeTruthy()
    expect(cookieValue(res)).not.toBe(cookieValue(first))
  })

  it('stores only a hash of the refresh token', async () => {
    const first = await register()
    const raw = cookieValue(first).split('=')[1]
    const sessions = await RefreshSession.find()
    expect(sessions).toHaveLength(1)
    expect(sessions[0].tokenHash).not.toBe(raw)
    expect(sessions[0].tokenHash).toHaveLength(64)
  })

  it('treats reuse of an old token as theft and revokes the whole chain', async () => {
    const first = await register()
    const second = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieValue(first))
    const reuse = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieValue(first))
    expect(reuse.status).toBe(401)
    const afterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieValue(second))
    expect(afterReuse.status).toBe(401)
  })

  it('fails without a cookie and rejects foreign origins', async () => {
    expect((await request(app).post('/api/v1/auth/refresh')).status).toBe(401)
    const first = await register()
    const evil = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', cookieValue(first))
      .set('Origin', 'https://evil.test')
    expect(evil.status).toBe(403)
    expect(evil.body.code).toBe('ORIGIN_NOT_ALLOWED')
  })

  it('does not refresh an expired session', async () => {
    const first = await register()
    await RefreshSession.updateMany({}, { expiresAt: new Date(Date.now() - 1000) })
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieValue(first))
    expect(res.status).toBe(401)
  })
})

describe('logout', () => {
  it('revokes the session and clears the cookie', async () => {
    const first = await register()
    const out = await request(app).post('/api/v1/auth/logout').set('Cookie', cookieValue(first))
    expect(out.status).toBe(200)
    expect(cookieOf(out)).toMatch(/mv_rt=;/)
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookieValue(first))
    expect(res.status).toBe(401)
  })

  it('succeeds even when already signed out', async () => {
    expect((await request(app).post('/api/v1/auth/logout')).status).toBe(200)
  })
})

describe('phone enrollment and persistent login', () => {
  it('accepts multiple accounts without email and enforces phone uniqueness across roles', async () => {
    const patient = await register({ email: '' })
    expect(patient.status).toBe(201)
    expect(patient.body.user.email).toBeUndefined()
    const doctor = { role: 'doctor', registrationNumber: 'MH-123', email: undefined }
    const duplicate = await register({ ...doctor, phoneNumber: '+91 (98765) 43210' })
    expect(duplicate.status).toBe(409)
    expect(duplicate.body.code).toBe('PHONE_TAKEN')
    expect((await register({ ...doctor, phoneNumber: '9876543211' })).status).toBe(201)
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ phoneNumber: '9876543211', password: 'SyntheticPatient42!' })
    expect(login.body.user.role).toBe('doctor')
  })

  it('enrolls an email-only account once and keeps its original identity', async () => {
    const old = await register()
    await User.updateOne({ _id: old.body.user.id }, { $unset: { phoneNumber: '' } })
    const enroll = (body) =>
      request(app)
        .post('/api/v1/auth/enroll-phone')
        .send({
          email: 'ASHA@example.test',
          password: 'SyntheticPatient42!',
          phoneNumber: '9876543211',
          ...body,
        })
    expect((await enroll({ password: 'wrong' })).status).toBe(401)
    const result = await enroll()
    expect(result.body.user.id).toBe(old.body.user.id)
    expect(result.body.user.patientCode).toBe(old.body.user.patientCode)
    expect(result.body.user.phoneNumber).toBe('+919876543211')
    expect((await enroll({ phoneNumber: '9876543212' })).status).toBe(401)
    expect(
      (
        await request(app).post('/api/v1/auth/login').send({
          email: 'asha@example.test',
          password: 'SyntheticPatient42!',
        })
      ).status,
    ).toBe(422)
  })

  it.each([true, false])(
    'preserves the cookie persistence choice (%s) after refresh',
    async (stayLoggedIn) => {
      await register()
      const login = await request(app)
        .post('/api/v1/auth/login')
        .send({ phoneNumber: '9876543210', password: 'SyntheticPatient42!', stayLoggedIn })
      expect(login.status).toBe(200)
      expect(/Max-Age=/.test(cookieOf(login))).toBe(stayLoggedIn)
      const rotated = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookieValue(login))
      expect(rotated.status).toBe(200)
      expect(rotated.body.stayLoggedIn).toBe(stayLoggedIn)
      expect(/Max-Age=/.test(cookieOf(rotated))).toBe(stayLoggedIn)
    },
  )
})
