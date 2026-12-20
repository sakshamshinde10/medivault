import { expect, test } from '@playwright/test'
import { account, signIn, upload } from './fixtures'

test('guest redirect, sign-in, reload and logout', async ({ page, request }) => {
  const patient = await account(request)
  await page.goto('/app/documents')
  await expect(page).toHaveURL(/\/login/)
  await signIn(page, patient.phone)
  await page.reload()
  await expect(page).toHaveURL(/\/app/)
  await page.goto('/app/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.goto('/app/documents')
  await expect(page).toHaveURL(/\/login/)
})

test('logout clears an already-open tab in the same browser context', async ({ page, context, request }) => {
  const patient = await account(request)
  await signIn(page, patient.phone, true)
  const second = await context.newPage()
  await second.goto('/app/documents')
  await expect(second.getByRole('heading', { name: 'My Documents' })).toBeVisible()
  await page.goto('/app/settings')
  const logout = page.waitForResponse((res) => res.url().endsWith('/api/v1/auth/logout'))
  await page.getByRole('button', { name: 'Sign out' }).click()
  expect((await logout).status()).toBe(200)
  await expect(page).toHaveURL(/\/(login)?$/)
  await expect(second).toHaveURL(/\/login/, { timeout: 3000 })
})

test('doctor logout in one tab closes the shared record in another', async ({ page, context, request }) => {
  const patient = await account(request)
  const doctor = await account(request, 'doctor')
  const documentId = await upload(request, patient.headers)
  const response = await request.post('/api/v1/shares', {
    headers: patient.headers, data: { documentIds: [documentId], expiresInHours: 1 },
  })
  expect(response.status()).toBe(201)
  const share = await response.json()

  await signIn(page, doctor.phone, true)
  const viewer = await context.newPage()
  await viewer.goto('/doctor')
  await viewer.getByLabel('Share code').fill(share.code)
  await viewer.getByRole('button', { name: 'Open', exact: true }).click()
  await expect(viewer.getByRole('timer')).toBeVisible()
  const viewerUrl = viewer.url()

  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(viewer).toHaveURL(/\/login/)
  await expect(viewer.getByRole('timer')).toHaveCount(0)
  expect(await viewer.evaluate(() => sessionStorage.getItem('mv.viewing'))).toBeNull()
  await viewer.goto(viewerUrl)
  await expect(viewer).toHaveURL(/\/login/)
})

test('keyboard focus reaches login inputs and password visibility', async ({ page }) => {
  await page.goto('/login')
  const phone = page.getByLabel('Phone number')
  await phone.focus()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
})
