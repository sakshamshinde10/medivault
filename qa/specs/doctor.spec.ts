import { expect, test } from '@playwright/test'
import { account, signIn, upload } from './fixtures'

test('doctor opens QR dialog and sees account identity', async ({ page, request }) => {
  const doctor = await account(request, 'doctor')
  await signIn(page, doctor.phone)
  await page.getByRole('button', { name: 'Generate QR Code' }).click()
  await expect(page.getByRole('dialog').getByText(doctor.user.name, { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText(/Waiting for patient approval/)).toBeVisible()
})

test('prescription editor removes route and quantity and marks required fields', async ({ page, request }) => {
  const patient = await account(request)
  const doctor = await account(request, 'doctor')
  const documentId = await upload(request, patient.headers)
  const created = await request.post('/api/v1/shares', {
    headers: patient.headers, data: { documentIds: [documentId], expiresInHours: 1 },
  })
  const share = await created.json()
  await signIn(page, doctor.phone)
  await page.getByLabel('Share code').fill(share.code)
  await page.getByRole('button', { name: 'Open', exact: true }).click()
  await expect(page).toHaveURL(/\/doctor\/view\//)
  await page.goto('/doctor/prescriptions/new?share=' + share.id)
  await page.getByRole('button', { name: /add (another )?medicine/i }).click()
  await expect(page.locator('label[for="med-0-name"] [data-required-mark]')).toBeVisible()
  await expect(page.locator('#med-0-dose')).toHaveAttribute('required', '')
  await expect(page.locator('label[for="med-0-strength"] [data-required-mark]')).toHaveCount(0)
  await expect(page.getByLabel('Route', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel(/quantity/i)).toHaveCount(0)
})
