import { expect, test } from '@playwright/test'
import { account, signIn } from './fixtures'

for (const width of [320, 375, 390, 430, 768, 1024, 1366, 1920]) {
  for (const role of ['patient', 'doctor']) {
    test(role + ' routes fit width ' + width, async ({ page, request }) => {
      await page.setViewportSize({ width, height: 900 })
      const user = await account(request, role)
      await signIn(page, user.phone)
      const routes = role === 'patient'
        ? ['/app', '/app/documents', '/app/share', '/app/assistant', '/app/settings']
        : ['/doctor', '/doctor/patients', '/doctor/consultations', '/doctor/prescriptions']
      const overflow = []
      for (const route of routes) {
        await page.goto(route)
        await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        const pixels = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (pixels > 1) overflow.push({ route, pixels })
      }
      expect(overflow).toEqual([])
    })
  }
}
