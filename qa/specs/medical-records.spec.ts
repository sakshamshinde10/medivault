import { expect, test } from '@playwright/test'
import { account, signIn } from './fixtures'

test('upload from browser saves a reviewable record', async ({ page, request }) => {
  const patient = await account(request)
  await signIn(page, patient.phone)
  await page.goto('/app/documents')
  const upload = page.waitForResponse((res) => res.url().endsWith('/api/v1/documents') && res.request().method() === 'POST')
  await page.locator('input[type=file]').setInputFiles({
    name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% synthetic test file qa\n%%EOF\n'),
  })
  const result = await upload
  expect(result.status()).toBe(202)
  const { documentId } = await result.json()
  await expect.poll(async () => {
    const response = await request.get('/api/v1/documents/' + documentId, { headers: patient.headers })
    return (await response.json()).status
  }).toBe('needsReview')
  await page.goto('/app/documents/' + documentId)
  await expect(page.getByRole('heading', { name: 'Review your document' })).toBeVisible()
})
