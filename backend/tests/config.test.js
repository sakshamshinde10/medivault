import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config/env.js'

describe('loadConfig', () => {
  it('applies defaults', () => {
    const c = loadConfig({ JWT_ACCESS_SECRET: 'x'.repeat(32) })
    expect(c.port).toBe(4000)
    expect(c.corsOrigins).toEqual(['http://localhost:5173'])
    expect(c.mongoUri).toBeUndefined()
  })

  it('treats empty strings as unset and splits origins', () => {
    const c = loadConfig({
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      MONGODB_URI: '',
      CORS_ORIGINS: 'https://a.test, https://b.test',
    })
    expect(c.mongoUri).toBeUndefined()
    expect(c.corsOrigins).toEqual(['https://a.test', 'https://b.test'])
  })

  it('requires a signing secret outside tests', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_ACCESS_SECRET/)
    expect(() => loadConfig({ NODE_ENV: 'test' })).not.toThrow()
  })

  it('reports every invalid value at once', () => {
    expect(() => loadConfig({ PORT: 'abc', NODE_ENV: 'staging' })).toThrow(/NODE_ENV[\s\S]*PORT/)
  })

  describe('production', () => {
    const ok = {
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'x'.repeat(32),
      MONGODB_URI: 'mongodb+srv://u:p@cluster.example.net',
      SUPABASE_URL: 'https://abc.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'key',
      ENCRYPTION_MASTER_KEY: Buffer.alloc(32, 7).toString('base64'),
      CORS_ORIGINS: 'https://medivault.example.app',
    }

    it('accepts a complete setup and uses cross-site cookies', () => {
      const c = loadConfig(ok)
      expect(c.isProd).toBe(true)
      expect(c.auth).toMatchObject({ cookieSecure: true, cookieSameSite: 'none' })
    })

    it.each([
      ['MONGODB_URI', { MONGODB_URI: '' }],
      ['SUPABASE_URL', { SUPABASE_URL: '' }],
      ['SUPABASE_SERVICE_ROLE_KEY', { SUPABASE_SERVICE_ROLE_KEY: '' }],
      ['ENCRYPTION_MASTER_KEY', { ENCRYPTION_MASTER_KEY: '' }],
      ['CORS_ORIGINS', { CORS_ORIGINS: 'http://localhost:5173' }],
      ['CORS_ORIGINS', { CORS_ORIGINS: 'https://*.example.app' }],
    ])('rejects a missing or unsafe %s', (name, over) => {
      expect(() => loadConfig({ ...ok, ...over })).toThrow(new RegExp(name))
    })
  })
})
