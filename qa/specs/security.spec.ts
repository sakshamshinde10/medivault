import { expect, test } from '@playwright/test'

test('private collections require a session and set no-store', async ({ request }) => {
  for (const path of ['/documents', '/shares', '/doctor/dashboard', '/auth/me']) {
    const result = await request.get('/api/v1' + path)
    expect(result.status()).toBe(401)
    expect(result.headers()['cache-control']).toContain('no-store')
  }
})
