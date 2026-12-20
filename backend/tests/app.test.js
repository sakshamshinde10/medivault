import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { Router } from 'express'
import { z } from 'zod'
import express from 'express'
import { errorHandler } from '../src/middleware/errorHandler.js'
import { forbidden } from '../src/lib/errors.js'
import { validate } from '../src/middleware/validate.js'
import { buildApp, testConfig } from './helpers.js'

describe('system routes', () => {
  it('liveness answers without any dependency', async () => {
    const res = await request(buildApp()).get('/api/v1/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
  })

  it('readiness is 503 while the database is not connected', async () => {
    const res = await request(buildApp()).get('/api/v1/ready')
    expect(res.status).toBe(503)
    expect(res.body.checks).toEqual({ database: false, vectors: true })
  })
})

describe('errors and hardening', () => {
  it('returns the standard shape for unknown routes', async () => {
    const res = await request(buildApp()).get('/api/v1/nope')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ message: 'That endpoint does not exist.', code: 'ROUTE_NOT_FOUND' })
  })

  it('returns 400 for malformed JSON', async () => {
    const res = await request(buildApp())
      .post('/api/v1/anything')
      .set('content-type', 'application/json')
      .send('{bad')
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('BAD_JSON')
  })

  it('sets security headers, hides the framework and tags the request', async () => {
    const res = await request(buildApp()).get('/api/v1/health')
    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-request-id']).toBeTruthy()
  })

  it('only allows configured CORS origins', async () => {
    const app = buildApp({ CORS_ORIGINS: 'https://app.test' })
    const ok = await request(app).get('/api/v1/health').set('Origin', 'https://app.test')
    const bad = await request(app).get('/api/v1/health').set('Origin', 'https://evil.test')
    expect(ok.headers['access-control-allow-origin']).toBe('https://app.test')
    expect(bad.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('validate middleware and error mapping', () => {
  const probeApp = (config = testConfig()) => {
    const app = express()
    app.use(express.json())
    app.use((req, _res, next) => {
      req.log = { error() {} }
      next()
    })
    const probe = Router()
    probe.post(
      '/echo',
      validate({ body: z.object({ name: z.string().trim().min(1), age: z.number().int() }) }),
      (req, res) => res.json(req.body),
    )
    probe.get('/denied', () => {
      throw forbidden()
    })
    probe.get('/boom', () => {
      throw new Error('secret internals')
    })
    app.use('/t', probe)
    app.use(errorHandler(config))
    return app
  }

  it('rejects bad input with per-field details and passes parsed values through', async () => {
    const app = probeApp()
    const bad = await request(app).post('/t/echo').send({ name: '  ', age: 'x' })
    expect(bad.status).toBe(422)
    expect(bad.body.code).toBe('VALIDATION')
    expect(Object.keys(bad.body.details)).toEqual(['body.name', 'body.age'])

    const good = await request(app).post('/t/echo').send({ name: '  Asha ', age: 30 })
    expect(good.body).toEqual({ name: 'Asha', age: 30 })
  })

  it('maps AppError to its status and unknown errors to 500', async () => {
    const app = probeApp()
    expect((await request(app).get('/t/denied')).status).toBe(403)
    const boom = await request(app).get('/t/boom')
    expect(boom.status).toBe(500)
    expect(boom.body.code).toBe('INTERNAL')
  })

  it('hides internals in production', async () => {
    const app = probeApp(
      testConfig({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'p'.repeat(32),
        MONGODB_URI: 'mongodb://example.test/db',
        SUPABASE_URL: 'https://abc.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'key',
        ENCRYPTION_MASTER_KEY: Buffer.alloc(32, 7).toString('base64'),
        CORS_ORIGINS: 'https://medivault.example.app',
      }),
    )
    const res = await request(app).get('/t/boom')
    expect(JSON.stringify(res.body)).not.toContain('secret internals')
  })
})

describe('response headers', () => {
  it('forbids caching of API responses', async () => {
    const res = await request(buildApp()).get('/api/v1/health')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })
})
