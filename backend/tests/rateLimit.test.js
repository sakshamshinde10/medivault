import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { strictLimiter } from '../src/middleware/rateLimit.js'

describe('strictLimiter', () => {
  it('blocks the 21st attempt with the standard error shape', async () => {
    const app = express()
    app.post('/login', strictLimiter({ isTest: false }), (_req, res) => res.json({ ok: true }))
    for (let i = 0; i < 20; i++) expect((await request(app).post('/login')).status).toBe(200)
    const res = await request(app).post('/login')
    expect(res.status).toBe(429)
    expect(res.body.code).toBe('RATE_LIMITED')
  })
})
