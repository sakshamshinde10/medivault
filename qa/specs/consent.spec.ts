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

test('patient sees redemption and can reactivate the same code', async ({ page, request }) => {
  const patient = await account(request)
  const doctor = await account(request, 'doctor')
  const documentId = await upload(request, patient.headers)
  const created = await request.post('/api/v1/shares', {
    headers: patient.headers, data: { documentIds: [documentId], expiresInHours: 1 },
  })
  const share = await created.json()
  await signIn(page, patient.phone)
  await page.goto('/app/share')
  const card = page.getByRole('listitem').filter({ hasText: share.code })
  await expect(card.getByText('Not opened by anyone yet')).toBeVisible()
  const redeem = () => request.post('/api/v1/doctor/sessions', {
    headers: doctor.headers, data: { code: share.code },
  })
  const first = await redeem()
  expect(first.status()).toBe(201)
  const originalSession = (await first.json()).session
  await expect(card.getByText('Used', { exact: true })).toBeVisible({ timeout: 12_000 })
  await expect(card.getByText(/Synthetic doctor/)).toBeVisible()
  await expect(card.getByRole('timer')).toContainText(/Reactivate available for 0[89]:/)
  await page.reload()
  await expect(card.getByRole('timer')).toBeVisible()
  await card.getByRole('button', { name: 'Reactivate code' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Reactivate code' }).click()
  await expect(card.getByText('Reactivated', { exact: true })).toBeVisible()
  const replacement = await redeem()
  expect(replacement.status()).toBe(201)
  expect((await replacement.json()).session.expiresAt).toBe(originalSession.expiresAt)
  await expect(card.getByText('Used', { exact: true })).toBeVisible({ timeout: 12_000 })
  await expect(card.getByRole('button', { name: 'Reactivate code' })).toHaveCount(0)
})
