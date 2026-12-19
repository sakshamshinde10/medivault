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

export const patientBody = (over = {}) => ({
  role: 'patient',
  name: 'Asha Patil',
  email: 'asha@example.test',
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
