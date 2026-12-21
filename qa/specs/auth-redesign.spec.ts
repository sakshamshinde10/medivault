import { randomInt } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { password } from './fixtures'

for (const role of ['Patient', 'Doctor']) {
  test(role + ' registers through the redesigned form', async ({ page }) => {
    await page.goto('/register')
    await page.getByText(role, { exact: true }).click()
    await expect(page.getByRole('radio', { name: new RegExp('^' + role) })).toBeChecked()
    await expect(page.locator('label[for="phoneNumber"] [data-required-mark]')).toBeVisible()
    await expect(page.locator('label[for="email"] [data-required-mark]')).toHaveCount(0)
    await expect(page.locator('#email')).not.toHaveAttribute('required')
    await page.getByLabel('Full name').fill('Synthetic ' + role)
    await page.getByLabel('Phone number').fill(String(randomInt(9000100000, 9999999999)))
    if (role === 'Doctor') {
      await expect(page.locator('label[for="registrationNumber"] [data-required-mark]')).toBeVisible()
      await page.getByLabel('Medical registration number').fill('QA-' + randomInt(10000, 99999))
    } else {
      await expect(page.locator('#registrationNumber')).toHaveCount(0)
    }
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByLabel('Confirm password').fill('Mismatch12')
    await page.getByRole('checkbox', { name: /synthetic/i }).check()
    await page.getByRole('button', { name: 'Create account', exact: true }).click()
    await expect(page.getByText('Passwords do not match.')).toBeVisible()
    await page.getByLabel('Confirm password').fill(password)
    await page.getByRole('button', { name: 'Create account', exact: true }).click()
    await expect(page).toHaveURL(role === 'Doctor' ? /\/doctor$/ : /\/app\/profile$/)
  })
}

test('desktop illustration animates, can be paused and survives auth navigation', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  const line = page.locator('[data-scan]')
  await expect.poll(() => line.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThan(0.4)
  await page.getByRole('button', { name: 'Pause illustration' }).click()
  await expect(page.getByText('Original preserved')).toBeVisible()
  const illustration = await page.getByRole('img', { name: /sample prescription being scanned/ }).elementHandle()
  await page.screenshot({ path: testInfo.outputPath('desktop-login.png') })
  await page.getByRole('link', { name: 'Create an account' }).click()
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  expect(await illustration?.evaluate((el) => el.isConnected)).toBe(true)
  await expect(page.getByRole('button', { name: 'Play illustration' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('desktop-signup.png'), fullPage: true })
})

test('recovery pages use the authentication layout and handle unavailable recovery', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible()
  await page.getByLabel('Email address', { exact: true }).fill('unknown@example.test')
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('alert')).toContainText('Password recovery is unavailable')
  await page.goto('/reset-password#token=invalid')
  await expect(page.getByRole('heading', { name: 'Create a new password' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('This reset link is invalid')
  await expect(page).toHaveURL(/\/reset-password$/)
})

test('reduced motion has a static completed illustration and language switching works', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  await expect(page.getByRole('button', { name: 'Pause illustration' })).toBeHidden()
  await expect(page.getByText('Structured Record')).toBeVisible()
  await expect(page.locator('[data-scan]')).toHaveCSS('opacity', '0')
  await page.getByRole('button', { name: 'Change language' }).click()
  await page.getByRole('menuitem', { name: /हिन्दी|हिंदी/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Welcome back')
})

for (const width of [320, 390, 768, 1024, 1920]) {
  test('auth layout fits ' + width + ' pixels', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 720 })
    for (const route of ['/login', '/register']) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const aside = page.locator('.auth-showcase')
      if (width < 1024) await expect(aside).toBeHidden()
      else await expect(aside).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      await expect(page.getByRole('button', { name: route === '/login' ? 'Sign in' : 'Create account', exact: true })).toBeEnabled()
      if (width === 390) await page.screenshot({ path: testInfo.outputPath(route.slice(1) + '-mobile.png'), fullPage: true })
    }
  })
}
