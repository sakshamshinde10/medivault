import { expect, type APIRequestContext, type Page } from '@playwright/test'

import { validProfile } from '../../backend/tests/helpers.js'
import { randomInt } from 'node:crypto'
export const password = 'SyntheticQA12!'
export async function account(request: APIRequestContext, role = 'patient', profile = true) {
  const phone = String(randomInt(9000100000, 9999999999))
  const name = 'Synthetic ' + role
  const response = await request.post('/api/v1/auth/register', {
    data: { role, name, phoneNumber: phone, password, confirmPassword: password, registrationNumber: 'QA-' + phone },
  })
  expect(response.status()).toBe(201)
  const { user, token } = await response.json()
  const headers = { Authorization: 'Bearer ' + token }
  if (role === 'patient' && profile) {
    const saved = await request.put('/api/v1/patient/profile', {
      headers,
      data: validProfile({ fullName: name }),
    })
    expect(saved.ok()).toBeTruthy()
  }
  return { user, phone, headers }
}

export async function signIn(page: Page, phone: string, stayLoggedIn = false) {
  await page.goto('/login')
  await page.getByLabel('Phone number').fill(phone)
  await page.getByLabel('Password', { exact: true }).fill(password)
  if (stayLoggedIn) await page.getByRole('checkbox', { name: 'Stay logged in' }).check()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/(app|doctor)(\/|$)/)
}

export async function upload(request: APIRequestContext, headers: Record<string, string>, variant = 1) {
  const result = await request.post('/api/v1/documents', {
    headers, multipart: { file: { name: 'synthetic.pdf', mimeType: 'application/pdf',
      buffer: Buffer.from(`%PDF-1.4\n% synthetic test file qa\n% variant ${variant}\n%%EOF\n`) } },
  })
  expect(result.status()).toBe(202)
  const { documentId } = await result.json()
  await expect.poll(async () => {
    const record = await request.get('/api/v1/documents/' + documentId, { headers })
    return (await record.json()).status
  }).toMatch(/needsReview|ready|confirmed/)
  return documentId as string
}
