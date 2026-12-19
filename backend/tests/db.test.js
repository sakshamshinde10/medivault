import { MongoMemoryServer } from 'mongodb-memory-server'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { connectDb, disconnectDb } from '../src/db/connect.js'
import { buildApp } from './helpers.js'

describe('database connection', () => {
  let mongod
  beforeAll(async () => {
    mongod = await MongoMemoryServer.create()
    await connectDb(mongod.getUri())
  })
  afterAll(async () => {
    await disconnectDb()
    await mongod.stop()
  })

  it('readiness turns 200 once MongoDB is connected', async () => {
    const res = await request(buildApp()).get('/api/v1/ready')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ready', checks: { database: true, vectors: true } })
  })

  it('refuses to connect without a URI', async () => {
    await expect(connectDb(undefined)).rejects.toThrow(/MONGODB_URI/)
  })
})
