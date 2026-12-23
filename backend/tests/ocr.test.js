import request from 'supertest'
import sharp from 'sharp'
import mongoose from 'mongoose'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryVectorStore } from '../src/ai/retrieval/vectorStore.js'
import { createLocalStorage } from '../src/lib/storage.js'
import { createEncryptedStorage } from '../src/lib/encryptedStorage.js'
import { ProcessingError } from '../src/lib/processingError.js'
import { MedicalDocument } from '../src/modules/documents/document.model.js'
import { createDictionary } from '../src/modules/ocr/dictionary.js'
import { OcrJob } from '../src/modules/ocr/ocr.model.js'
import { assessQuality } from '../src/modules/ocr/quality.js'
import { compareField, contains, differenceFlags, reconcile } from '../src/modules/ocr/reconcile.js'
import { transcribe, transcriptionSchema } from '../src/modules/ocr/transcribe.js'
import { createVisionProvider, linesFromAnnotation, OcrError } from '../src/modules/ocr/vision.js'
import { buildApp, clearDb, patientBody, useTestDb } from './helpers.js'
import { fakeExtractor, bloodRaw } from './documents.helpers.js'

let cleanup
let dir
beforeAll(async () => {
  cleanup = await useTestDb()
  await OcrJob.syncIndexes()
  dir = await mkdtemp(path.join(os.tmpdir(), 'mv-ocr-'))
})
afterAll(async () => {
  await cleanup()
  await rm(dir, { recursive: true, force: true })
})
beforeEach(clearDb)

// Synthetic prescription drawn on the fly: no real patient data.
const LINES = [
  'Dr. A. Example  -  Example Clinic',
  'Date: 12/01/2026',
  'Tab Metformin 500 mg 1-0-1 x 30 days',
  'Cap Amoxicillin 250 mg TDS x 5 days',
]
const scanImage = (seed = 'a', { width = 1200, height = 1600, format = 'png' } = {}) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
        <rect width="100%" height="100%" fill="#fff"/>
        ${LINES.map((l, i) => `<text x="80" y="${200 + i * 140}" font-size="44" font-family="sans-serif">${l}</text>`).join('')}
        <text x="80" y="1400" font-size="20" fill="#888">${seed}</text>
      </svg>`,
    ),
  )
    .toFormat(format)
    .toBuffer()

const read = (value) => ({ value, status: 'read' })
const none = { value: null, status: 'absent' }
const med = (over = {}) => ({
  rawLine: 'Tab Metformin 500 mg 1-0-1 x 30 days',
  page: 1,
  box: [240, 50, 290, 700],
  name: read('Metformin'),
  strength: read('500 mg'),
  dosage: none,
  frequency: read('1-0-1'),
  duration: read('30 days'),
  instructions: none,
  ...over,
})
const reading = (over = {}) => ({
  documentClass: 'handwrittenPrescription',
  doctorName: read('Dr. A. Example'),
  facility: read('Example Clinic'),
  date: read('12/01/2026'),
  patientName: none,
  diagnosis: [],
  medicines: [med()],
  labTests: [],
  followUp: none,
  notes: [],
  ...over,
})
const ocrLines = (...texts) =>
  texts.map((text, i) => ({ text, box: [0.05, 0.1 + i * 0.08, 0.6, 0.05], confidence: 0.9 }))
const fakeVision = (...texts) => ({
  name: 'google-vision',
  available: true,
  async recognize() {
    return { lines: ocrLines(...texts) }
  },
})

function reader(answer, seen = []) {
  return {
    ...fakeExtractor(bloodRaw()),
    async readImages(args) {
      seen.push(args)
      const out = await (typeof answer === 'function' ? answer(args, seen.length) : answer)
      return typeof out === 'string' ? out : JSON.stringify(out)
    },
  }
}

async function setup({ answer = reading(), vision, dictionary, seen = [], env = {} } = {}) {
  const storage = createEncryptedStorage(createLocalStorage(dir))
  const vectors = createMemoryVectorStore()
  // A fixed key, as in production, so a "restarted" app can still open earlier files.
  const app = buildApp(
    { ENCRYPTION_MASTER_KEY: 'ab'.repeat(32), ...env },
    {
      extractor: reader(answer, seen),
      storage,
      vectors,
      vision: vision ?? { name: 'google-vision', available: false, reason: 'notConfigured' },
      dictionary,
    },
  )
  const register = async (over) => ({
    Authorization: `Bearer ${(await request(app).post('/api/v1/auth/register').send(patientBody(over))).body.token}`,
  })
  const patient = await register()
  const other = await register({ email: 'ravi@example.test', name: 'Ravi K' })
  const send = async (seed = 'a', headers = patient) =>
    request(app)
      .post('/api/v1/documents/prescriptions')
      .set(headers)
      .field('consent', 'true')
      .attach('file', await scanImage(seed), `${seed}.png`)
  const finish = async () => {
    await app.locals.ocr.worker.idle()
    await app.locals.assistant.settled()
  }
  const get = (id, headers = patient) =>
    request(app).get(`/api/v1/documents/${id}/ocr`).set(headers)
  return { app, storage, vectors, patient, other, send, finish, get, seen }
}

const reviewOf = (result, edit = () => {}) => {
  const value = (f) => (['agree', 'single'].includes(f.status) ? f.value : null)
  const body = {
    header: Object.fromEntries(Object.entries(result.header).map(([k, f]) => [k, value(f)])),
    medicines: result.medicines.map((m) => ({
      id: m.id,
      ...Object.fromEntries(Object.entries(m.fields).map(([k, f]) => [k, value(f)])),
    })),
  }
  edit(body)
  return body
}

describe('reading and comparing', () => {
  it('keeps unclear readings as candidates, never as values', () => {
    const parsed = transcriptionSchema.parse(
      reading({ medicines: [med({ strength: { value: '50 mg', status: 'ambiguous' } })] }),
    )
    expect(parsed.medicines[0].strength).toMatchObject({ value: null, candidates: ['50 mg'] })
  })

  it('does not match 5 mg inside 0.5 mg or 25 mg', () => {
    expect(contains('Tab X 0.5 mg', '5 mg')).toBe(false)
    expect(contains('Tab X 25 mg', '5 mg')).toBe(false)
    expect(contains('Tab X 5mg od', '5 mg')).toBe(true)
  })

  it('flags a missing decimal point and a unit conflict', () => {
    expect(differenceFlags('0.5 mg', '05 mg')).toContain('decimalPoint')
    expect(differenceFlags('500 mg', '500 mcg')).toContain('unit')
    const f = compareField(
      { value: '5 mg', status: 'read' },
      ocrLines('Tab X 0.5 mg'),
      'strength',
      'google-vision',
    )
    expect(f.status).toBe('conflict')
    expect(f.candidates.map((c) => c.value)).toEqual(['5 mg', '0.5mg'])
  })

  it('reports name disagreements and medicine lines the model missed', () => {
    const result = reconcile(transcriptionSchema.parse(reading()), {
      name: 'google-vision',
      pages: [{ lines: ocrLines('Tab Metforman 500 mg 1-0-1', 'x', 'Cap Zed 10 mg OD') }],
    })
    expect(result.medicines[0].fields.name.status).toBe('conflict')
    expect(result.medicines[0].fields.strength.status).toBe('agree')
    expect(result.missedLines.map((l) => l.text)).toEqual(['Cap Zed 10 mg OD'])
  })

  it('marks everything single-engine without independent OCR', () => {
    const result = reconcile(transcriptionSchema.parse(reading()), null)
    expect(result.medicines[0].fields.strength.status).toBe('single')
  })

  it('retries malformed JSON once, then fails safely', async () => {
    let calls = 0
    await expect(
      transcribe({ readImages: async () => (calls++, '{oops') }, []),
    ).rejects.toMatchObject({ code: 'INVALID_OUTPUT' })
    expect(calls).toBe(2)
  })

  it('never sends the other engine’s text to the model', async () => {
    const seen = []
    const { send, finish } = await setup({ vision: fakeVision('SECRETOCRTEXT 5 mg'), seen })
    await send()
    await finish()
    expect(seen[0].system + seen[0].prompt).not.toContain('SECRETOCRTEXT')
  })

  it('turns Vision’s word tree into lines with page-relative boxes', () => {
    const word = (text, x, brk) => ({
      confidence: 0.8,
      boundingBox: {
        vertices: [
          { x, y: 10 },
          { x: x + 50, y: 30 },
        ],
      },
      symbols: [...text].map((ch, i) => ({
        text: ch,
        property: i === text.length - 1 && brk ? { detectedBreak: { type: brk } } : undefined,
      })),
    })
    const lines = linesFromAnnotation({
      pages: [
        {
          width: 200,
          height: 100,
          blocks: [
            { paragraphs: [{ words: [word('Tab', 0, 'SPACE'), word('X', 60, 'LINE_BREAK')] }] },
          ],
        },
      ],
    })
    expect(lines).toEqual([{ text: 'Tab X', box: [0, 0.1, 0.55, 0.2], confidence: 0.8 }])
  })

  it('maps Vision quota errors and reports when it is not configured', async () => {
    expect(createVisionProvider({ enabled: false }).available).toBe(false)
    const vision = createVisionProvider(
      { timeoutMs: 10 },
      { client: { documentTextDetection: async () => Promise.reject({ code: 8 }) } },
    )
    await expect(vision.recognize(Buffer.from('x'))).rejects.toMatchObject({ reason: 'quota' })
  })

  it('suggests dictionary matches only when a dataset is supplied', () => {
    expect(createDictionary().available).toBe(false)
    const dictionary = createDictionary({
      data: {
        source: 'Test fixture',
        medicines: [{ generic: 'Metformin', brands: ['Glycomet'], strengths: ['500 mg'] }],
      },
    })
    expect(dictionary.lookup('Tab Glycomet', '500mg')).toMatchObject({
      match: 'exact',
      candidates: [{ generic: 'Metformin', strengthListed: true }],
    })
    expect(dictionary.lookup('Metformn').match).toBe('similar')
  })

  it('gives photo tips for poor images', async () => {
    const sharpPage = await assessQuality(await scanImage())
    expect(sharpPage.issues).toEqual([])
    const bad = await sharp(await scanImage())
      .resize(500)
      .blur(6)
      .modulate({ brightness: 0.25 })
      .png()
      .toBuffer()
    expect((await assessQuality(bad)).issues).toEqual(
      expect.arrayContaining(['lowResolution', 'blurry', 'dark']),
    )
  })
})

describe('prescription scan jobs', () => {
  it('needs consent', async () => {
    const { app, patient } = await setup()
    const res = await request(app)
      .post('/api/v1/documents/prescriptions')
      .set(patient)
      .attach('file', await scanImage(), 'a.png')
    expect(res.status).toBe(422)
    expect(await OcrJob.countDocuments()).toBe(0)
  })

  it('stores the scan first, processes it, and adds nothing to the record before review', async () => {
    const { send, finish, get } = await setup({ vision: fakeVision(...LINES) })
    const res = await send()
    expect(res.status).toBe(202)
    await finish()
    const body = (await get(res.body.documentId)).body
    expect(body.status).toBe('needsReview')
    expect(body.job).toMatchObject({ status: 'done', stage: 'finished' })
    expect(body.result.medicines[0].fields.strength.status).toBe('agree')
    expect(body.result.missedLines).toHaveLength(1)
    const doc = await MedicalDocument.findById(res.body.documentId)
    expect(doc.fields).toHaveLength(0)
  })

  it('encrypts the readings and the file at rest', async () => {
    const { send, finish, storage } = await setup({ vision: fakeVision(...LINES) })
    const { body } = await send()
    await finish()
    const raw = await mongoose.connection
      .collection('medicaldocuments')
      .findOne({ _id: body.documentId })
    expect(raw.ocrData.startsWith('__enc1:')).toBe(true)
    expect(JSON.stringify(raw)).not.toContain('Metformin')
    const onDisk = await createLocalStorage(dir).read(raw.fileKey)
    expect(onDisk.subarray(0, 6).toString()).toBe('MPENC1')
    expect((await storage.read(raw.fileKey)).subarray(1, 4).toString()).toBe('PNG')
  })

  it('does not start a second job for the same file', async () => {
    const { send, finish } = await setup()
    const [a, b] = [await send(), await send()]
    expect(b.body.documentId).toBe(a.body.documentId)
    await finish()
    expect(await OcrJob.countDocuments()).toBe(1)
  })

  it('carries on without Vision and says so', async () => {
    const vision = {
      name: 'google-vision',
      available: true,
      recognize: async () => {
        throw new OcrError('quota')
      },
    }
    const { send, finish, get } = await setup({ vision })
    const { body } = await send()
    await finish()
    const result = (await get(body.documentId)).body.result
    expect(result.providers.ocr).toMatchObject({ ok: false, reason: 'quota' })
    expect(result.medicines[0].fields.name.status).toBe('single')
  })

  it('retries a provider timeout a limited number of times, then fails clearly', async () => {
    const { send, finish, get } = await setup({
      answer: () => {
        throw new ProcessingError('AI_ERROR', 'timeout')
      },
    })
    const { body } = await send()
    await finish()
    const state = (await get(body.documentId)).body
    expect(state).toMatchObject({ status: 'failed', failureCode: 'AI_ERROR' })
    expect(state.job.attempts).toBe(3)
  })

  it('resumes a job whose server died', async () => {
    const first = await setup({ answer: () => new Promise(() => {}) })
    const { body } = await first.send()
    await new Promise((r) => setTimeout(r, 200))
    // Simulate the crash: the lease of the running job has run out.
    await OcrJob.updateOne({ documentId: body.documentId }, { leaseUntil: new Date(0) })
    const second = await setup({ vision: fakeVision(...LINES) })
    await second.app.locals.documents.recoverInterrupted()
    await second.finish()
    const job = await OcrJob.findOne({ documentId: body.documentId })
    expect({ status: job.status, attempts: job.attempts, error: job.errorCode }).toEqual({
      status: 'done',
      attempts: 2,
      error: null,
    })
  })

  it('re-reads only uncertain lines and keeps the conflict for the patient', async () => {
    const seen = []
    const { send, finish, get } = await setup({
      seen,
      vision: fakeVision('Tab Metformin 850 mg 1-0-1 x 30 days'),
    })
    const { body } = await send()
    await finish()
    const result = (await get(body.documentId)).body.result
    expect(result.stats.regionPasses).toBe(1)
    expect(seen).toHaveLength(2)
    const strength = result.medicines[0].fields.strength
    expect(strength.status).toBe('conflict')
    expect(strength.candidates.map((c) => c.provider)).toEqual(
      expect.arrayContaining(['gemini', 'google-vision', 'gemini-region']),
    )
  })

  it('records only what the patient accepted, and keeps unreadable values empty', async () => {
    const answer = reading({
      medicines: [
        med({ strength: { status: 'unreadable' }, duration: { status: 'unreadable' } }),
        med({ name: { status: 'unreadable' }, rawLine: '[illegible]', box: null }),
      ],
    })
    const { app, patient, send, finish, get, vectors } = await setup({ answer })
    const { body } = await send()
    await finish()
    const { result } = (await get(body.documentId)).body
    const res = await request(app)
      .put(`/api/v1/documents/${body.documentId}/ocr/review`)
      .set(patient)
      .send(reviewOf(result))
    expect(res.status).toBe(200)
    await app.locals.assistant.settled()
    const doc = await MedicalDocument.findById(body.documentId)
    expect(doc.status).toBe('confirmed')
    expect(doc.fields.filter((f) => f.key === 'medication').map((f) => f.value)).toEqual([
      'Metformin',
    ])
    expect(doc.fields.some((f) => f.key === 'dose')).toBe(false)
    expect(doc.sourceText.join(' ')).toContain('could not be reliably read')
    expect(res.body.result.medicines[0].fields.strength.review).toMatchObject({
      outcome: 'unresolved',
      reviewerRole: 'patient',
    })
    // Reviewing again replaces the search entry instead of adding a second one.
    const before = (await vectors.listIndexed(doc.patientId)).size
    await request(app)
      .put(`/api/v1/documents/${body.documentId}/ocr/review`)
      .set(patient)
      .send(reviewOf(result, (b) => (b.medicines[0].strength = '500 mg')))
    await app.locals.assistant.settled()
    expect((await vectors.listIndexed(doc.patientId)).size).toBe(before)
    expect(
      (await MedicalDocument.findById(body.documentId)).fields.find((f) => f.key === 'dose'),
    ).toMatchObject({ value: '500 mg', state: 'edited' })
  })

  it('hides every scan endpoint from another patient and from signed-out callers', async () => {
    const { app, other, send, finish } = await setup()
    const { body } = await send()
    await finish()
    const base = `/api/v1/documents/${body.documentId}`
    const attempts = [
      request(app).get(`${base}/ocr`),
      request(app).get(`${base}/pages/1`),
      request(app).post(`${base}/ocr`).send({ consent: true }),
      request(app).post(`${base}/ocr/regions`).send({ medicineId: 'med_1' }),
      request(app)
        .put(`${base}/ocr/review`)
        .send({
          header: {
            doctorName: null,
            facility: null,
            date: null,
            patientName: null,
            followUp: null,
          },
          medicines: [],
        }),
      request(app).delete(`${base}/ocr`),
    ]
    for (const attempt of attempts) expect((await attempt.set(other)).status).toBe(404)
    expect((await request(app).get(`${base}/ocr`)).status).toBe(401)
  })

  it('serves the upright page image to its owner', async () => {
    const { app, patient, send, finish } = await setup()
    const { body } = await send()
    await finish()
    const res = await request(app).get(`/api/v1/documents/${body.documentId}/pages/1`).set(patient)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('image/jpeg')
  })
})
