import { expect, test } from '@playwright/test'
import { account, signIn, upload } from './fixtures'

test('manual share opens, then patient revocation ends the doctor view', async ({ page, request }) => {
  const patient = await account(request)
  const doctor = await account(request, 'doctor')
  const documentId = await upload(request, patient.headers)
  const created = await request.post('/api/v1/shares', {
    headers: patient.headers, data: { documentIds: [documentId], expiresInHours: 1 },
  })
  expect(created.status()).toBe(201)
  const share = await created.json()
  await signIn(page, doctor.phone)
  await page.getByLabel('Share code').fill(share.code)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page).toHaveURL(/\/doctor\/view\//)
  await expect(page.getByRole('timer')).toBeVisible()
  expect((await request.post('/api/v1/shares/' + share.id + '/revoke', { headers: patient.headers })).ok()).toBeTruthy()
  await expect(page).toHaveURL(/\/doctor$/, { timeout: 20_000 })
  await expect(page.getByText(/patient stopped sharing/i)).toBeVisible()
})
