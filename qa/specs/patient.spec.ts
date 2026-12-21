import { expect, test } from '@playwright/test'
import { account, signIn } from './fixtures'

test('new patient reaches onboarding', async ({ page, request }) => {
  const patient = await account(request, 'patient', false)
  await signIn(page, patient.phone)
  await expect(page).toHaveURL(/\/app\/profile$/)
})

test('patient opens empty documents and assistant', async ({ page, request }) => {
  const patient = await account(request)
  await signIn(page, patient.phone)
  await page.goto('/app/documents')
  await expect(page.getByText('No documents yet')).toBeVisible()
  await expect(page.getByText(/External AI services process uploaded files/)).toBeVisible()
  await page.goto('/app/assistant')
  await expect(page.getByRole('heading', { name: 'AI Assistant' })).toBeVisible()
  await expect(page.getByText(/answer general health questions/)).toBeVisible()
  await expect(page.getByText(/external AI provider/)).toBeVisible()
})

test('patient can retry after the document list request loses its connection', async ({ page, request }) => {
  const patient = await account(request)
  await signIn(page, patient.phone)
  await page.goto('/app/documents')
  await expect(page.getByText('No documents yet')).toBeVisible()
  const documentsEndpoint = /\/api\/v1\/documents(?:\?.*)?$/
  await page.route(documentsEndpoint, (route) => route.abort('internetdisconnected'))
  await page.reload()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await page.unroute(documentsEndpoint)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('No documents yet')).toBeVisible()
})

test('camera denial keeps manual sharing available', async ({ page, request }) => {
  const patient = await account(request)
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: async () => { throw new DOMException('Denied for test', 'NotAllowedError') },
    })
  })
  await signIn(page, patient.phone)
  await page.goto('/app/share')
  await page.getByRole('button', { name: 'Scan Doctor QR Code' }).click()
  await expect(page.getByRole('dialog').getByText('Camera access was blocked')).toBeVisible()
  await page.getByRole('button', { name: 'Use manual sharing' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Create a manual share code' })).toBeVisible()
})
