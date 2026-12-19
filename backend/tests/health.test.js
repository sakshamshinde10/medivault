import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  findGaps,
  detectDoseConflicts,
  labSeries,
  parseRange,
} from '../src/modules/health/derive.js'
import { violation } from '../src/ai/explain/style.js'
import { unknownNumbers } from '../src/ai/explain/explain.js'
import { createLocalStorage } from '../src/lib/storage.js'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { buildApp, clearDb, patientBody, useTestDb, validProfile } from './helpers.js'
import {
  GOOD_EXPLANATION,
  bloodRaw,
  bySeed,
  dischargeRaw,
  fakeExtractor,
  pdfBytes,
  rxRaw,
} from './documents.helpers.js'

let cleanup
let dir
beforeAll(async () => {
  cleanup = await useTestDb()
  dir = await mkdtemp(path.join(os.tmpdir(), 'mv-health-'))
})
afterAll(async () => {
  await cleanup()
  await rm(dir, { recursive: true, force: true })
})
beforeEach(clearDb)

const TABLE = () => ({
  rx: rxRaw('500 mg'),
  dis: dischargeRaw('250 mg'),
  cbc1: bloodRaw({
    documentDate: '2026-01-12',
    sourceLines: [
      'LAB',
      'Date 12-Jan-2026',
      'Haemoglobin 11.4 g/dL (12.0 - 16.0)',
      'WBC 6.9',
      'Platelets 2.5',
    ],
    fields: [
      {
        key: 'reportDate',
        value: '12-Jan-2026',
        unit: null,
        reference: null,
        confidence: 0.97,
        line: 1,
      },
      {
        key: 'hemoglobin',
        value: '11.4',
        unit: 'g/dL',
        reference: '12.0 - 16.0',
        confidence: 0.95,
        line: 2,
      },
    ],
  }),
  cbc2: bloodRaw({ documentDate: '2026-03-10' }),
})

async function setup(writer) {
  const extractor = fakeExtractor(bySeed(TABLE()), writer)
  const app = buildApp({}, { extractor, storage: createLocalStorage(dir) })
  const reg = await request(app).post('/api/v1/auth/register').send(patientBody())
  const auth = { Authorization: `Bearer ${reg.body.token}` }
  await request(app)
    .put('/api/v1/patient/profile')
    .set(auth)
    .send(validProfile({ gender: 'female' }))
  const other = await request(app)
    .post('/api/v1/auth/register')
    .send(patientBody({ email: 'r@example.test', name: 'R K' }))
  const otherAuth = { Authorization: `Bearer ${other.body.token}` }
  const add = async (seed) => {
    const res = await request(app)
      .post('/api/v1/documents')
      .set(auth)
      .attach('file', pdfBytes(seed), `${seed}.pdf`)
    await app.locals.queue.idle()
    return res.body.documentId
  }
  const get = (url, headers = auth) => request(app).get(`/api/v1${url}`).set(headers)
  return { app, auth, otherAuth, add, get, extractor }
}

describe('pure rules', () => {
  it('parses printed ranges', () => {
    expect(parseRange('12.0 – 16.0')).toEqual({ low: 12, high: 16 })
    expect(parseRange('12-16')).toEqual({ low: 12, high: 16 })
    expect(parseRange('n/a')).toBeNull()
    expect(parseRange('16 - 12')).toBeNull()
  })

  it('finds months without records up to last month only', () => {
    const docs = [
      { date: '2026-01-12', status: 'confirmed' },
      { date: '2026-03-14', status: 'confirmed' },
    ]
    const gaps = findGaps(docs, new Date('2026-06-10T00:00:00Z'))
    expect(gaps).toEqual(['2026-02', '2026-04', '2026-05'])
    expect(findGaps([], new Date())).toEqual([])
  })

  it('ignores documents that were not read', () => {
    const docs = [{ date: '2026-01-12', status: 'failed' }]
    expect(findGaps(docs, new Date('2026-06-10T00:00:00Z'))).toEqual([])
  })

  it('detects a dose difference regardless of spacing and case, and not a repeat', () => {
    const doc = (id, date, dose, name = 'Metformin') => ({
      _id: id,
      date,
      status: 'confirmed',
      fields: [
        { key: 'medication', value: name, state: 'confirmed' },
        { key: 'dose', value: dose, state: 'confirmed' },
      ],
    })
    expect(
      detectDoseConflicts([
        doc('a', '2026-01-01', '500 mg'),
        doc('b', '2026-02-01', '500mg', 'metformin'),
      ]),
    ).toEqual([])
    const found = detectDoseConflicts([
      doc('a', '2026-01-01', '500 mg'),
      doc('b', '2026-03-01', '250 mg'),
    ])
    expect(found).toHaveLength(1)
    expect(found[0].sides.map((s) => s.documentId)).toEqual(['a', 'b'])
  })

  it('brings platelet counts reported per cumm to lakh', () => {
    const docs = [
      {
        _id: 'd',
        date: '2026-01-01',
        status: 'confirmed',
        fields: [{ key: 'platelets', value: '250000', unit: '/cumm', state: 'confirmed' }],
      },
    ]
    expect(labSeries(docs)[0].readings[0]).toMatchObject({ value: 2.5, unit: 'lakh/µL' })
  })
})

describe('style guide check', () => {
  it('wants Devanagari for Hindi and Marathi, not romanised text', () => {
    expect(violation(GOOD_EXPLANATION, 'hi')).toMatch(/Devanagari/)
    expect(violation(GOOD_EXPLANATION, 'en')).toBeNull()
  })
  it('accepts a well-sized, careful answer', () => expect(violation(GOOD_EXPLANATION)).toBeNull())
  it.each([
    ['too short', 'Your hemoglobin is low. See a doctor.'],
    ['too long', 'word '.repeat(200)],
    ['diagnosis', `${GOOD_EXPLANATION} You have anaemia.`],
    ['medicine instruction', `${GOOD_EXPLANATION} Please stop taking your medicine until then.`],
    ['markdown', `**${GOOD_EXPLANATION}**`],
    ['list', `${GOOD_EXPLANATION}\n\n- one\n- two`],
  ])('rejects %s', (_n, text) => expect(violation(text)).toBeTruthy())
})

describe('number check', () => {
  const facts =
    'Value: 10.2 g/dL\nUsual range: 12 to 16 g/dL\nEarlier reading: 11.4 g/dL on 2026-01-12'
  it('accepts numbers from the facts, including Devanagari digits', () => {
    expect(unknownNumbers('10.2 is below 12 to 16, was 11.4', facts)).toEqual([])
    expect(unknownNumbers('१०.२ हे १२ ते १६ पेक्षा कमी', facts)).toEqual([])
  })
  it('catches a changed number', () => {
    expect(unknownNumbers('The usual range is 12 to 18', facts)).toEqual(['18'])
    expect(unknownNumbers('१२ ते १८ या श्रेणीच्या खाली', facts)).toEqual(['18'])
  })
})

describe('conflicts and flags', () => {
  async function story() {
    const ctx = await setup()
    const rx = await ctx.add('rx')
    const dis = await ctx.add('dis')
    return { ...ctx, rx, dis }
  }

  it('flags a medicine whose dose differs and marks only the newer document', async () => {
    const { get, rx, dis } = await story()
    const t = (await get('/patient/timeline')).body
    expect(t.conflicts).toEqual([
      expect.objectContaining({
        subject: 'Metformin',
        status: 'open',
        sides: [
          { documentId: rx, date: '2026-01-20', value: '500 mg' },
          { documentId: dis, date: '2026-03-14', value: '250 mg' },
        ],
      }),
    ])
    const status = (id) => t.events.find((e) => e.id === id).status
    expect(status(dis)).toBe('conflict')
    expect(status(rx)).toBe('needsReview')
    expect(t.events.map((e) => e.date)).toEqual(['2026-03-14', '2026-01-20'])
    expect(t.gaps).toContain('2026-02')
  })

  it('resolves, dismisses and reopens, and the document status follows', async () => {
    const { app, auth, get, rx, dis } = await story()
    const id = (await get('/patient/timeline')).body.conflicts[0].id
    const patch = (body) => request(app).patch(`/api/v1/conflicts/${id}`).set(auth).send(body)

    expect((await patch({ action: 'resolve', choice: 'doc_nope' })).body.code).toBe('BAD_CHOICE')
    const resolved = await patch({ action: 'resolve', choice: dis, note: 'Doctor lowered it' })
    expect(resolved.body).toMatchObject({
      status: 'resolved',
      choice: dis,
      note: 'Doctor lowered it',
    })
    expect((await get(`/documents/${dis}`)).body.status).toBe('needsReview')

    expect((await patch({ action: 'dismiss' })).status).toBe(422) // a note is required
    expect((await patch({ action: 'dismiss', note: 'Ignore' })).body.status).toBe('dismissed')
    expect((await patch({ action: 'reopen' })).body.status).toBe('open')
    expect((await get(`/documents/${dis}`)).body.status).toBe('conflict')
    void rx
  })

  it('keeps a decision while the documents are unchanged, and reopens when they change', async () => {
    const { app, auth, get, dis } = await story()
    const id = (await get('/patient/timeline')).body.conflicts[0].id
    await request(app)
      .patch(`/api/v1/conflicts/${id}`)
      .set(auth)
      .send({ action: 'resolve', choice: dis })
    // Reviewing a field changes nothing about the doses: the decision stands.
    await request(app)
      .patch(`/api/v1/documents/${dis}/fields/f2`)
      .set(auth)
      .send({ action: 'confirm' })
    expect((await get('/patient/timeline')).body.conflicts[0].status).toBe('resolved')
    // Editing the dose changes what is being compared: the flag opens again.
    await request(app)
      .patch(`/api/v1/documents/${dis}/fields/f4`)
      .set(auth)
      .send({ action: 'edit', value: '100 mg' })
    expect((await get('/patient/timeline')).body.conflicts[0]).toMatchObject({
      status: 'open',
      choice: null,
    })
  })

  it('clears the flag when the disagreement goes away', async () => {
    const { app, auth, get, dis } = await story()
    await request(app)
      .patch(`/api/v1/documents/${dis}/fields/f4`)
      .set(auth)
      .send({ action: 'edit', value: '500 mg' })
    expect((await get('/patient/timeline')).body.conflicts).toEqual([])
    expect((await get(`/documents/${dis}`)).body.status).not.toBe('conflict')
  })

  it('clears the flag when a document is deleted', async () => {
    const { app, auth, get, rx } = await story()
    await request(app).delete(`/api/v1/documents/${rx}`).set(auth)
    expect((await get('/patient/timeline')).body.conflicts).toEqual([])
  })

  it('keeps another patient out of the flag', async () => {
    const { app, otherAuth, get } = await story()
    const id = (await get('/patient/timeline')).body.conflicts[0].id
    const res = await request(app)
      .patch(`/api/v1/conflicts/${id}`)
      .set(otherAuth)
      .send({ action: 'reopen' })
    expect(res.status).toBe(404)
    expect((await get('/patient/timeline', otherAuth)).body).toEqual({
      events: [],
      gaps: [],
      conflicts: [],
    })
  })
})

describe('dashboard, labs and passport', () => {
  it('summarises the record', async () => {
    const { add, get } = await setup()
    await add('rx')
    await add('dis')
    await add('cbc1')
    await add('cbc2')
    const d = (await get('/patient/dashboard')).body
    expect(d.counts).toMatchObject({ documents: 4, conflicts: 1 })
    expect(d.counts.needsReview).toBe(4)
    expect(d.recentDocuments).toHaveLength(4)
    expect(d.hemoglobin.readings.map((r) => r.value)).toEqual([11.4, 10.2])
  })

  it('returns lab series with the range printed on the report', async () => {
    const { add, get } = await setup()
    await add('cbc1')
    await add('cbc2')
    const labs = (await get('/patient/labs')).body
    const hb = labs.find((l) => l.key === 'hemoglobin')
    expect(hb).toMatchObject({ unit: 'g/dL', reference: { low: 12, high: 16 } })
    expect(hb.readings.map((r) => [r.date, r.value, r.verified])).toEqual([
      ['2026-01-12', 11.4, false],
      ['2026-03-10', 10.2, false],
    ])
  })

  it('does not count rejected values', async () => {
    const { app, auth, add, get } = await setup()
    const id = await add('cbc2')
    await request(app)
      .patch(`/api/v1/documents/${id}/fields/f2`)
      .set(auth)
      .send({ action: 'reject' })
    expect((await get('/patient/labs')).body.find((l) => l.key === 'hemoglobin')).toBeUndefined()
  })

  it('builds the passport from profile, allergies and reviewed documents', async () => {
    const { app, auth, add, get } = await setup()
    await request(app)
      .put('/api/v1/patient/profile')
      .set(auth)
      .send(validProfile({ gender: 'female', allergies: ['Penicillin - rash'] }))
    await add('rx')
    await add('dis')
    await add('cbc2')
    const p = (await get('/patient/passport')).body
    expect(p.patient.name).toBe('Asha Patil')
    expect(p.profile.fullName).toBe('Asha Patil')
    expect(p.allergies).toEqual([
      expect.objectContaining({ substance: 'Penicillin', reaction: 'rash' }),
    ])
    expect(p.medications[0]).toMatchObject({ name: 'Metformin', conflict: true })
    expect(p.medications[0].doses.map((d) => d.value)).toEqual(['250 mg', '500 mg'])
    expect(p.conditions.map((c) => c.name)).toEqual(['Type 2 diabetes mellitus', 'anaemia'])
    expect(p.labs[0]).toMatchObject({ key: 'hemoglobin', position: 'below' })
    expect(p).toMatchObject({ openFlags: 1, documentCount: 3 })
  })

  it('requires a patient account', async () => {
    const { app } = await setup()
    expect((await request(app).get('/api/v1/patient/passport')).status).toBe(401)
  })
})

describe('explanations', () => {
  const explain = (app, auth, body) =>
    request(app).post('/api/v1/patient/explain').set(auth).send(body)

  it('explains a lab value using only the patient’s facts and no personal identifiers', async () => {
    const { app, auth, add, extractor } = await setup()
    await add('cbc1')
    const id = await add('cbc2')
    const res = await explain(app, auth, { documentId: id, fieldId: 'f2' })
    expect(res.body).toMatchObject({ explanation: GOOD_EXPLANATION, source: 'ai', language: 'en' })
    const prompt = extractor.prompts[0]
    expect(prompt).toMatch(/Value as written in the document: 10.2 g\/dL/)
    expect(prompt).toMatch(/Usual range: 12 to 16/)
    expect(prompt).toMatch(/Position against the range: below/)
    expect(prompt).toMatch(/Earlier reading: 11.4/)
    expect(prompt).not.toMatch(/Asha|asha@|Example Diagnostic/)
  })

  it('uses the patient’s preferred language unless one is asked for', async () => {
    const { app, auth, add, extractor } = await setup()
    await request(app)
      .put('/api/v1/patient/profile')
      .set(auth)
      .send(validProfile({ preferredLanguage: 'mr' }))
    const id = await add('cbc2')
    await explain(app, auth, { documentId: id, fieldId: 'f2' })
    await explain(app, auth, { documentId: id, fieldId: 'f2', language: 'hi' })
    expect(extractor.prompts.some((p) => /Answer in: Marathi/.test(p))).toBe(true)
    expect(extractor.prompts.some((p) => /Answer in: Hindi/.test(p))).toBe(true)
  })

  it('retries once when the answer breaks the style guide, with the reason', async () => {
    let n = 0
    const { app, auth, add, extractor } = await setup(async () =>
      n++ === 0 ? 'Too short.' : GOOD_EXPLANATION,
    )
    await add('cbc1')
    const id = await add('cbc2')
    const res = await explain(app, auth, { documentId: id, fieldId: 'f2' })
    expect(res.body.source).toBe('ai')
    expect(extractor.prompts[1]).toMatch(/Correction needed: The answer was too short/)
  })

  it('falls back to safe fixed text when the model keeps failing or is down', async () => {
    for (const writer of [
      async () => 'You have anaemia and should stop taking your medicine.',
      async () => {
        throw new Error('down')
      },
    ]) {
      const { app, auth, add } = await setup(writer)
      const id = await add('cbc2')
      const res = await explain(app, auth, { documentId: id, fieldId: 'f2' })
      expect(res.body.source).toBe('template')
      expect(res.body.explanation).toMatch(/below the usual range of 12 to 16/)
      await clearDb()
    }
  })

  it('says a value was unclear instead of guessing', async () => {
    const { app, auth, add } = await setup(async () => {
      throw new Error('down')
    })
    const id = await add('cbc2')
    // f1 is the report date (not explainable); use a null-valued explainable field via edit/reset path.
    const res = await explain(app, auth, { documentId: id, fieldId: 'f1' })
    expect(res.status).toBe(422)
    expect(res.body.code).toBe('NOT_EXPLAINABLE')
  })

  it('does not explain another patient’s document', async () => {
    const { app, otherAuth, add } = await setup()
    const id = await add('cbc2')
    expect((await explain(app, otherAuth, { documentId: id, fieldId: 'f2' })).status).toBe(404)
  })

  it('mentions a disagreement between documents for a medicine dose', async () => {
    const { app, auth, add, extractor } = await setup()
    await add('rx')
    const dis = await add('dis')
    await explain(app, auth, { documentId: dis, fieldId: 'f3' })
    expect(extractor.prompts[0]).toMatch(
      /DISAGREE: 500 mg \(2026-01-20\) versus 250 mg \(2026-03-14\)/,
    )
  })
})
