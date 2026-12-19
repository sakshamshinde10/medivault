import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp, clearDb, patientBody, useTestDb, validProfile } from './helpers.js'

let cleanup
let app
beforeAll(async () => {
  cleanup = await useTestDb()
  app = buildApp()
})
afterAll(() => cleanup())
beforeEach(clearDb)

const signUp = async (over) =>
  (await request(app).post('/api/v1/auth/register').send(patientBody(over))).body.token
const put = (token, body) =>
  request(app).put('/api/v1/patient/profile').set('Authorization', `Bearer ${token}`).send(body)
const get = (token) =>
  request(app).get('/api/v1/patient/profile').set('Authorization', `Bearer ${token}`)

describe('patient profile', () => {
  it('is null before onboarding', async () => {
    const token = await signUp()
    const res = await get(token)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ profile: null })
  })

  it('saves and returns the profile without internal ids', async () => {
    const token = await signUp()
    const saved = await put(token, validProfile())
    expect(saved.status).toBe(200)
    expect(saved.body.profile.city).toBe('Pune')
    expect(saved.body.profile.patientId).toBeUndefined()
    expect(saved.body.profile._id).toBeUndefined()
    expect(saved.body.profile.completedAt).toBeTruthy()
    expect((await get(token)).body.profile.emergencyName).toBe('Meera Patil')
  })

  it('keeps completedAt when edited later', async () => {
    const token = await signUp()
    const first = await put(token, validProfile())
    const second = await put(token, validProfile({ weightKg: 64 }))
    expect(second.body.profile.weightKg).toBe(64)
    expect(second.body.profile.completedAt).toBe(first.body.profile.completedAt)
  })

  it('accepts empty lists, a blank blood group and no height', async () => {
    const token = await signUp()
    const res = await put(token, validProfile({ conditions: [], bloodGroup: '', heightCm: null }))
    expect(res.status).toBe(200)
    expect(res.body.profile.bloodGroup).toBeNull()
    expect(res.body.profile.heightCm).toBeNull()
    expect(res.body.profile.conditions).toEqual([])
  })

  it('also accepts a profile that leaves height out entirely', async () => {
    const token = await signUp()
    const { heightCm, ...rest } = validProfile()
    void heightCm
    expect((await put(token, rest)).status).toBe(200)
  })

  it.each([
    ['gender', { gender: '' }],
    ['weight', { weightKg: undefined }],
    ['city', { city: '' }],
    ['state', { state: '' }],
    ['contact number', { contactPhone: '' }],
  ])('requires %s', async (_n, over) => {
    const token = await signUp()
    const res = await put(token, validProfile(over))
    expect(res.status).toBe(422)
  })

  it.each([
    ['future date of birth', { dateOfBirth: '2999-01-01' }, 'body.dateOfBirth'],
    ['impossible height', { heightCm: 900 }, 'body.heightCm'],
    ['bad PIN', { pinCode: '012345' }, 'body.pinCode'],
    ['bad phone', { emergencyPhone: '12345' }, 'body.emergencyPhone'],
    ['bad contact number', { contactPhone: '12345' }, 'body.contactPhone'],
    ['unknown state', { state: 'Atlantis' }, 'body.state'],
    ['unknown language', { preferredLanguage: 'fr' }, 'body.preferredLanguage'],
  ])('rejects %s', async (_name, over, field) => {
    const token = await signUp()
    const res = await put(token, validProfile(over))
    expect(res.status).toBe(422)
    expect(res.body.details[field]).toBeTruthy()
  })

  it('isolates patients from each other', async () => {
    const a = await signUp()
    const b = await signUp({ email: 'b@example.test', name: 'Bhavna Shah' })
    await put(a, validProfile())
    expect((await get(b)).body.profile).toBeNull()
  })

  it('requires sign-in and the patient role', async () => {
    expect((await request(app).get('/api/v1/patient/profile')).status).toBe(401)
    const doctor = (
      await request(app)
        .post('/api/v1/auth/register')
        .send(patientBody({ role: 'doctor', registrationNumber: 'MH-1', email: 'd@example.test' }))
    ).body.token
    const res = await get(doctor)
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('WRONG_ROLE')
  })
})
