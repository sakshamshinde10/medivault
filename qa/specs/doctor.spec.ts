import { expect, test } from '@playwright/test'
import { account, signIn } from './fixtures'

test('doctor opens QR dialog and sees account identity', async ({ page, request }) => {
  const doctor = await account(request, 'doctor')
  await signIn(page, doctor.phone)
  await page.getByRole('button', { name: 'Generate QR Code' }).click()
  await expect(page.getByRole('dialog').getByText(doctor.user.name, { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText(/Waiting for patient approval/)).toBeVisible()
})
