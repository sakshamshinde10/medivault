import request from 'supertest'
import pino from 'pino'
import { createApp } from '../src/app.js'
import { loadConfig } from '../src/config/env.js'

export const testConfig = (overrides = {}) =>
  loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', ...overrides })

export const buildApp = (overrides = {}, deps = {}) =>
  createApp(testConfig(overrides), {
    logger: pino({ level: 'silent' }),
    ...deps,
  })

import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import { connectDb, disconnectDb } from '../src/db/connect.js'

/** Spins up an in-memory MongoDB for one test file. Returns a cleanup function. */
export async function useTestDb() {
  const mongod = await MongoMemoryServer.create()
  await connectDb(mongod.getUri())
  await mongoose.connection.syncIndexes?.()
  return async () => {
    await disconnectDb()
    await mongod.stop()
  }
}

export const clearDb = async () => {
  for (const c of Object.values(mongoose.connection.collections)) await c.deleteMany({})
}

let fixturePhone = 9000000100

export const patientBody = (over = {}) => ({
  role: 'patient',
  name: 'Asha Patil',
  email: 'asha@example.test',
  phoneNumber: String(fixturePhone++),
  password: 'Passw0rdOK',
  consent: true,
  ...over,
})

export const validProfile = (over = {}) => ({
  fullName: 'Asha Patil',
  dateOfBirth: '1990-05-14',
  gender: 'female',
  bloodGroup: 'B+',
  contactPhone: '9000054321',
  heightCm: 158,
  weightKg: 60,
  address: '12 Example Lane',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411005',
  conditions: ['Type 2 diabetes'],
  allergies: ['Penicillin - rash'],
  medications: ['Metformin 500 mg'],
  surgeries: [],
  hospitalisations: [],
  emergencyName: 'Meera Patil',
  emergencyRelationship: 'sibling',
  emergencyPhone: '9000012345',
  preferredLanguage: 'en',
  accessibility: ['largeText'],
  ...over,
})

export const cookieOf = (res) => res.headers['set-cookie']?.find((c) => c.startsWith('mv_rt='))
export const cookieValue = (res) => cookieOf(res)?.split(';')[0]

/**
 * Wraps a supertest app so doctor requests carry a viewing session. Redeeming a code also opens a
 * session for it; the token is then sent on that share's routes (or the latest one otherwise).
 */
export function viewingApi(app) {
  const byShare = new Map()
  const latest = new Map()
  const codes = new Map() // token -> code, so a timed-out session can be reopened
  const key = (headers) => headers.Authorization ?? ''
  const raw = (method, url, headers, body) => {
    const r = request(app)[method](`/api/v1${url}`).set(headers)
    return body ? r.send(body) : r
  }
  return async (method, url, headers, body) => {
    const isDoctor = url.startsWith('/doctor')
    let extra = {}
    if (isDoctor && url !== '/doctor/redeem' && url !== '/doctor/sessions') {
      const m = url.match(/\/doctor\/shares\/([^/]+)/)
      const token = (m && byShare.get(`${key(headers)}|${m[1]}`)) ?? latest.get(key(headers))
      if (token) extra = { 'X-Viewing-Session': token }
    }
    let res = await raw(method, url, { ...headers, ...extra }, body)
    // Older tests jump the clock by days; a session that merely idled out is reopened for them.
    if (
      ['SESSION_IDLE', 'SESSION_EXPIRED', 'SESSION_ENDED'].includes(res.body?.code) &&
      extra['X-Viewing-Session']
    ) {
      const code = codes.get(extra['X-Viewing-Session'])
      const reopened = await raw('post', '/doctor/sessions', headers, { code })
      if (reopened.status === 201) {
        for (const [k, v] of byShare)
          if (v === extra['X-Viewing-Session']) byShare.set(k, reopened.body.token)
        latest.set(key(headers), reopened.body.token)
        codes.set(reopened.body.token, code)
        res = await raw(method, url, { ...headers, 'X-Viewing-Session': reopened.body.token }, body)
      }
    }
    if (url === '/doctor/redeem' && res.status === 200) {
      const opened = await raw('post', '/doctor/sessions', headers, { code: body.code })
      if (opened.status === 201) {
        byShare.set(`${key(headers)}|${res.body.shareId}`, opened.body.token)
        latest.set(key(headers), opened.body.token)
        codes.set(opened.body.token, body.code)
      }
    }
    return res
  }
}
