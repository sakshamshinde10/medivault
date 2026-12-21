import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { randomInt } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import express from '../backend/node_modules/express/index.js'

const started = performance.now()
const { buildApp, useTestDb, validProfile } = await import('../backend/tests/helpers.js')
const imported = performance.now()
const cleanup = await useTestDb()
const connected = performance.now()
const dir = fileURLToPath(new URL('../frontend/dist/', import.meta.url))
const index = await readFile(dir + 'index.html', 'utf8')
if (!index.includes('/assets/')) throw new Error('Build the frontend before profiling.')
const port = Number(process.env.MEDIIPASS_PERF_PORT ?? 4199)
const url = 'http://127.0.0.1:' + port
const api = buildApp({ BCRYPT_COST: '10', CORS_ORIGINS: url })
// The same local origin serves the production build and an isolated synthetic database.
const site = express()
site.use('/api/v1', (req, res, next) => {
  req.url = '/api/v1' + req.url
  api(req, res, next)
})
site.use('/assets', express.static(dir + 'assets'))
site.use((_req, res) => res.type('html').send(index))
const server = site.listen(port, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({ channel: 'chrome' })
const results = []
const round = (n) => Math.round(n)
try {
  for (let i = 0; i < 3; i++) {
    for (const role of ['patient', 'doctor']) {
      const context = await browser.newContext()
      const page = await context.newPage()
      const phoneNumber = String(randomInt(9000100000, 9999999999))
      const password = 'SyntheticPerf12!'
      const profile = await context.request.post(url + '/api/v1/auth/register', {
        data: { role, name: 'Synthetic Performance', phoneNumber, password, confirmPassword: password, registrationNumber: 'PERF-' + phoneNumber },
      })
      if (!profile.ok()) throw new Error('Synthetic signup failed: ' + profile.status())
      const registration = (await profile.json())
      if (role === 'patient') {
        const saved = await context.request.put(url + '/api/v1/patient/profile', {
          headers: { authorization: 'Bearer ' + registration.token },
          data: validProfile(),
        })
        if (!saved.ok()) throw new Error('Synthetic profile failed: ' + saved.status())
      }
      await context.clearCookies()

      const responses = new Set()
      page.on('response', (response) => {
        const location = new URL(response.url())
        if (location.origin === url && location.pathname.endsWith('.js')) responses.add(location.pathname)
      })
      const startPage = performance.now()
      await page.goto(url + '/login')
      await page.locator('#password').waitFor()
      const visibleMs = round(performance.now() - startPage)
      const firstJs = await Promise.all([...responses].map(async (file) => gzipSync(await readFile(dir + file.slice(1))).length))

      await page.locator('#phoneNumber').fill(phoneNumber)
      await page.locator('#password').fill(password)
      const startLogin = performance.now()
      const logged = page.waitForResponse((r) => r.url().endsWith('/auth/login'))
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      const loginResponse = await logged
      if (!loginResponse.ok()) throw new Error('Synthetic login failed: ' + loginResponse.status())
      const loginMs = round(performance.now() - startLogin)
      await page.waitForURL(role === 'patient' ? '**/app' : '**/doctor')
      await page.locator('main h1').first().waitFor()
      const dashboardMs = round(performance.now() - startLogin)
      const refreshStart = performance.now()
      await page.reload()
      await page.locator('main h1').first().waitFor()
      const reloadMs = round(performance.now() - refreshStart)

      const startSignup = performance.now()
      const signup = await context.request.post(url + '/api/v1/auth/register', {
        data: { role, name: 'Synthetic Signup', phoneNumber: String(randomInt(9000100000, 9999999999)), password, confirmPassword: password, registrationNumber: 'PERF-SIGNUP' },
      })
      if (!signup.ok()) throw new Error('Signup sample failed: ' + signup.status())
      results.push({ role, visibleMs, loginMs, dashboardMs, reloadMs, signupMs: round(performance.now() - startSignup), loginJsGzipBytes: firstJs.reduce((a, b) => a + b, 0) })
      await context.close()
    }
  }
  console.log(JSON.stringify({ moduleLoadMs: round(imported - started), localDbReadyMs: round(connected - imported), results }, null, 2))
} finally {
  await browser.close()
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
  await cleanup()
}
