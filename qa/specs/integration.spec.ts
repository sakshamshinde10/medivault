import { expect, test } from '@playwright/test'
import { validProfile } from '../../backend/tests/helpers.js'
import { account, upload } from './fixtures'

test('patient-approved QR creates an audited session for the selected report', async ({ request }) => {
  const patient = await account(request)
  const doctor = await account(request, 'doctor')
  const documentId = await upload(request, patient.headers)
  const qr = await (await request.post('/api/v1/doctor/qr', { headers: doctor.headers })).json()
  const verified = await request.post('/api/v1/qr/verify', { headers: patient.headers, data: { token: qr.token } })
  expect((await verified.json()).doctorName).toBe(doctor.user.name)
  const approved = await request.post('/api/v1/qr/approve', {
    headers: patient.headers, data: { token: qr.token, documentIds: [documentId], expiresInHours: 1 },
  })
  expect(approved.status()).toBe(201)
  const result = await request.post('/api/v1/doctor/qr/' + qr.id + '/poll', { headers: doctor.headers })
  expect(result.status()).toBe(200)
  const { session } = await result.json()
  expect(session.documentCount).toBe(1)
  const log = await request.get('/api/v1/access-log', { headers: patient.headers })
  expect((await log.json()).some((entry) => entry.type === 'accessGranted' && entry.shareId === session.shareId)).toBeTruthy()
})

test('existing share reflects opted-in profile changes and excludes new or deleted reports', async ({ request }) => {
  const patient = await account(request)
  const doctor = await account(request, 'doctor')
  const first = await upload(request, patient.headers)
  const created = await request.post('/api/v1/shares', {
    headers: patient.headers,
    data: { documentIds: [first], includeProfile: true, expiresInHours: 1 },
  })
  expect(created.status()).toBe(201)
  const share = await created.json()
  const opened = await request.post('/api/v1/doctor/sessions', {
    headers: doctor.headers, data: { code: share.code },
  })
  expect(opened.status()).toBe(201)
  const { token } = await opened.json()
  const headers = { ...doctor.headers, 'X-Viewing-Session': token }
  const path = '/api/v1/doctor/shares/' + share.id
  const newDoc = await upload(request, patient.headers, 2)
  const list = await request.get(path, { headers })
  expect((await list.json()).documents.map((doc) => doc.id)).toEqual([first])
  expect(newDoc).not.toBe(first)
  const update = await request.put('/api/v1/patient/profile', {
    headers: patient.headers,
    data: validProfile({ allergies: ['Synthetic test allergy'] }),
  })
  expect(update.ok()).toBeTruthy()
  const overview = await request.get(path + '/overview', { headers })
  expect(overview.ok()).toBeTruthy()
  expect(JSON.stringify((await overview.json()).allergies)).toContain('Synthetic test allergy')
  expect((await request.delete('/api/v1/documents/' + first, { headers: patient.headers })).ok()).toBeTruthy()
  const afterDelete = await request.get(path, { headers })
  expect((await afterDelete.json()).documents).toEqual([])
})
