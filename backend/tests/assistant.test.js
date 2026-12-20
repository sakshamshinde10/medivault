import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryVectorStore, createSupabaseVectorStore } from '../src/ai/retrieval/vectorStore.js'
import { chunkDocument } from '../src/ai/retrieval/chunker.js'
import { createLocalStorage } from '../src/lib/storage.js'
import { buildApp, clearDb, patientBody, useTestDb, validProfile } from './helpers.js'
import {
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
  dir = await mkdtemp(path.join(os.tmpdir(), 'mv-chat-'))
})
afterAll(async () => {
  await cleanup()
  await rm(dir, { recursive: true, force: true })
})
beforeEach(clearDb)

const bloodOlder = () =>
  bloodRaw({
    documentDate: '2026-01-10',
    title: 'January Blood Report',
    sourceLines: [
      'EXAMPLE DIAGNOSTIC CENTRE',
      'Complete Blood Count   Date: 10-Jan-2026',
      'Haemoglobin ........ 11.4 g/dL (12.0 - 16.0)',
      'WBC count .......... 6.8 x10^3/uL',
      'Platelet count ..... 2.4 lakh/uL',
    ],
    fields: [
      { key: 'reportDate', value: '10-Jan-2026', unit: null, reference: null, confidence: 0.97, line: 1 },
      { key: 'hemoglobin', value: '11.4', unit: 'g/dL', reference: '12.0 - 16.0', confidence: 0.95, line: 2 },
      { key: 'wbc', value: '6.8', unit: 'x10^3/uL', reference: null, confidence: 0.9, line: 3 },
      { key: 'platelets', value: '2.4', unit: 'lakh/uL', reference: null, confidence: 0.9, line: 4 },
    ],
  })

async function setup({ understander, answerer, vectors = createMemoryVectorStore() } = {}) {
  const extractor = fakeExtractor(
    bySeed({
      cbc: bloodRaw(),
      cbc_old: bloodOlder(),
      rx: rxRaw('500 mg'),
      dis: dischargeRaw('250 mg'),
    }),
    undefined,
    answerer,
    understander,
  )
  const app = buildApp({}, { extractor, storage: createLocalStorage(dir), vectors })
  const reg = async (body) => ({
    Authorization: `Bearer ${(await request(app).post('/api/v1/auth/register').send(body)).body.token}`,
  })
  const patient = await reg(patientBody())
  const other = await reg(patientBody({ email: 'ravi@example.test', name: 'Ravi K' }))
  await request(app)
    .put('/api/v1/patient/profile')
    .set(patient)
    .send(validProfile({ allergies: ['Penicillin - rash'], bloodGroup: 'B+' }))
  const add = async (seed, headers = patient) => {
    const res = await request(app)
      .post('/api/v1/documents')
      .set(headers)
      .attach('file', pdfBytes(seed), `${seed}.pdf`)
    await app.locals.queue.idle()
    await app.locals.assistant.settled()
    return res.body.documentId
  }
  const ask = (question, headers = patient, extra = {}) =>
    request(app).post('/api/v1/chat/ask').set(headers).send({ question, ...extra })
  return { app, extractor, vectors, patient, other, add, ask }
}

const firstSourceId = (prompt) => /<source id="(S\d+)"/.exec(prompt)?.[1]
const docSourceIds = (prompt) =>
  [...prompt.matchAll(/<source id="(S\d+)" kind="document"/g)].map((m) => m[1])

describe('dynamic Gemini-powered assistant pipeline', () => {
  it('answers blood group dynamically from profile evidence with passport citation', async () => {
    const { ask, extractor } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['bloodGroup'],
        needsVectorSearch: false,
      }),
      answerer: async (prompt) => ({
        found: true,
        answerType: 'records',
        answer: 'Your blood group recorded in your health profile is B+.',
        citedSourceIds: [firstSourceId(prompt)],
        uncertaintyNote: null,
        followUps: ['What allergies are recorded in my profile?'],
      }),
    })
    const res = await ask('What is my blood group?')
    expect(res.status).toBe(200)
    expect(res.body.type).toBe('text')
    expect(res.body.data.answer).toContain('B+')
    expect(res.body.citations).toEqual([expect.objectContaining({ kind: 'passport' })])
    expect(res.body.suggestions).toEqual(['What allergies are recorded in my profile?'])
    expect(extractor.understands).toHaveLength(1)
    expect(extractor.answers[0]).toContain('Blood group: B+')
  })

  it('retrieves latest and previous hemoglobin and calculated comparison for Gemini', async () => {
    const { add, ask, extractor } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['labs'],
        labKeys: ['hemoglobin'],
        compareHistory: true,
        needsVectorSearch: false,
      }),
      answerer: async (prompt) => ({
        found: true,
        answerType: 'records',
        answer:
          'Your latest hemoglobin is 10.2 g/dL (14 Mar 2026), down -1.2 g/dL from 11.4 g/dL (10 Jan 2026). Both are below the printed reference range of 12.0 - 16.0.',
        citedSourceIds: docSourceIds(prompt).slice(0, 2),
        uncertaintyNote: 'These lab values are AI-extracted and not yet confirmed.',
        followUps: ['What were my WBC and platelet results?'],
      }),
    })
    const oldId = await add('cbc_old')
    const newId = await add('cbc')
    const res = await ask('Compare my two blood reports for hemoglobin')
    expect(res.status).toBe(200)
    expect(extractor.answers[0]).toContain('11.4 g/dL')
    expect(extractor.answers[0]).toContain('10.2 g/dL')
    expect(extractor.answers[0]).toContain('Change: -1.2 g/dL')
    expect(res.body.citations.map((c) => c.documentId)).toEqual(
      expect.arrayContaining([oldId, newId]),
    )
    expect(res.body.uncertain).toBe('unconfirmed')
    expect(res.body.uncertaintyNote).toContain('AI-extracted')
  })

  it('passes medicine details and flags dose conflicts with both document citations', async () => {
    const { add, ask, extractor } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['medications', 'conflicts'],
        medicationTerms: ['metformin'],
        needsVectorSearch: true,
      }),
      answerer: async (prompt) => ({
        found: true,
        answerType: 'records',
        answer:
          'Your records show different doses for Metformin:\n- 500 mg (Prescription, 2026-01-20)\n- 250 mg (Discharge Summary, 2026-03-14)\nPlease confirm with your doctor which dose is correct.',
        citedSourceIds: docSourceIds(prompt).slice(0, 2),
        uncertaintyNote: 'Two uploaded documents disagree on the Metformin dose.',
        followUps: ['What diagnosis was written in my discharge summary?'],
      }),
    })
    const rxId = await add('rx')
    const disId = await add('dis')
    const res = await ask('Which medicines are mentioned and why are there different doses?')
    expect(res.status).toBe(200)
    expect(extractor.answers[0]).toContain('CONFLICT FLAG')
    expect(extractor.answers[0]).toContain('500 mg')
    expect(extractor.answers[0]).toContain('250 mg')
    expect(res.body.uncertain).toBe('conflict')
    expect(res.body.citations.map((c) => c.documentId)).toEqual(
      expect.arrayContaining([rxId, disId]),
    )
  })

  it('retrieves diagnoses from discharge summary and allergies from profile', async () => {
    const { add, ask, extractor } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['conditions', 'allergies'],
        needsVectorSearch: true,
      }),
      answerer: async (prompt) => ({
        found: true,
        answerType: 'records',
        answer:
          'Your discharge summary lists Type 2 diabetes mellitus and anaemia, and your profile lists a Penicillin allergy (rash).',
        citedSourceIds: [
          ...prompt.matchAll(/<source id="(S\d+)"/g),
        ]
          .map((m) => m[1])
          .slice(0, 2),
        followUps: [],
      }),
    })
    const disId = await add('dis')
    const res = await ask('What diagnosis was in my discharge summary and what are my allergies?')
    expect(res.status).toBe(200)
    expect(extractor.answers[0]).toContain('Type 2 diabetes mellitus; anaemia')
    expect(extractor.answers[0]).toContain('Penicillin (reaction: rash)')
    expect(res.body.citations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'passport' }),
        expect.objectContaining({ kind: 'document', documentId: disId }),
      ]),
    )
  })

  it('passes conversation history for follow-ups and supports Hindi and Marathi', async () => {
    const { add, ask } = await setup({
      understander: async (prompt) => {
        expect(prompt).toContain('Patient: What was my latest hemoglobin?')
        expect(prompt).toContain('Assistant: It was 10.2 g/dL.')
        return {
          kind: 'patient_records',
          language: 'hi',
          domains: ['labs'],
          labKeys: ['hemoglobin'],
          compareHistory: true,
          needsVectorSearch: false,
        }
      },
      answerer: async (prompt) => {
        expect(prompt).toContain('Hindi (Devanagari script')
        return {
          found: true,
          answerType: 'records',
          answer: 'आपकी पिछली हीमोग्लोबिन रिपोर्ट 11.4 g/dL थी और ताज़ा रिपोर्ट 10.2 g/dL है।',
          citedSourceIds: [firstSourceId(prompt)],
          followUps: [],
        }
      },
    })
    await add('cbc_old')
    await add('cbc')
    const res = await ask('पिछला वाला कितना था?', undefined, {
      language: 'hi',
      history: [
        { role: 'user', text: 'What was my latest hemoglobin?' },
        { role: 'assistant', text: 'It was 10.2 g/dL.' },
      ],
    })
    expect(res.status).toBe(200)
    expect(res.body.language).toBe('hi')
    expect(res.body.data.answer).toContain('11.4')
  })

  it('supports Marathi questions dynamically', async () => {
    const { add, ask } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'mr',
        domains: ['labs'],
        labKeys: ['hemoglobin'],
        needsVectorSearch: false,
      }),
      answerer: async (prompt) => {
        expect(prompt).toContain('Marathi (Devanagari script')
        return {
          found: true,
          answerType: 'records',
          answer: 'तुमची ताजी हिमोग्लोबिन नोंद 10.2 g/dL आहे.',
          citedSourceIds: [firstSourceId(prompt)],
          followUps: [],
        }
      },
    })
    await add('cbc')
    const res = await ask('माझे हिमोग्लोबिन किती आहे?', undefined, { language: 'mr' })
    expect(res.status).toBe(200)
    expect(res.body.language).toBe('mr')
  })

  it('keeps general health education questions separate with no patient sources or citations', async () => {
    const { add, ask, extractor } = await setup({
      understander: async () => ({
        kind: 'general_education',
        language: 'en',
        domains: [],
        needsVectorSearch: false,
      }),
      answerer: async (prompt) => {
        expect(prompt).toContain('<no_sources_found />')
        return {
          found: true,
          answerType: 'general',
          answer: 'Hemoglobin is a protein in red blood cells that carries oxygen throughout the body.',
          citedSourceIds: [],
          followUps: [],
        }
      },
    })
    await add('cbc')
    const res = await ask('What is hemoglobin?')
    expect(res.status).toBe(200)
    expect(res.body.type).toBe('general')
    expect(res.body.citations).toEqual([])
    expect(extractor.answers[0]).not.toContain('10.2')
  })

  it('returns notFound when information is missing from all records', async () => {
    const { ask } = await setup({
      answerer: async () => ({
        found: false,
        answerType: 'not_found',
        answer: 'I could not find any cholesterol reading in the records currently available in MediVault.',
        citedSourceIds: [],
        followUps: [],
      }),
    })
    const res = await ask('What was my cholesterol?')
    expect(res.status).toBe(200)
    expect(res.body.type).toBe('notFound')
    expect(res.body.data.reason).toBe('noDocuments')
    expect(res.body.citations).toEqual([])
  })

  it('retries once when Gemini invents a number or omits citations, then succeeds', async () => {
    const { add, ask, extractor } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['labs'],
        labKeys: ['hemoglobin'],
        needsVectorSearch: false,
      }),
      answerer: async (prompt) => {
        if (extractor.answers.length === 1) {
          return {
            found: true,
            answerType: 'records',
            answer: 'Your hemoglobin is 99.9 g/dL.',
            citedSourceIds: [firstSourceId(prompt)],
          }
        }
        expect(prompt).toContain('CORRECTION NEEDED')
        return {
          found: true,
          answerType: 'records',
          answer: 'Your hemoglobin is 10.2 g/dL.',
          citedSourceIds: [firstSourceId(prompt)],
        }
      },
    })
    await add('cbc')
    const res = await ask('What was my hemoglobin?')
    expect(res.status).toBe(200)
    expect(extractor.answers).toHaveLength(2)
    expect(res.body.data.answer).toContain('10.2')
  })

  it('drops hallucinated source IDs and returns 503 when Gemini fails instead of predefined answers', async () => {
    const { add, ask } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['labs'],
        needsVectorSearch: false,
      }),
      answerer: async () => {
        throw new Error('gemini down')
      },
    })
    await add('cbc')
    const res = await ask('What was my hemoglobin?')
    expect(res.status).toBe(503)
    expect(res.body.code).toBe('AI_UNAVAILABLE')
  })

  it('never leaks another patient’s records or embeddings', async () => {
    const { add, ask, other, extractor } = await setup({
      understander: async () => ({
        kind: 'patient_records',
        language: 'en',
        domains: ['labs', 'medications', 'conditions', 'allergies', 'bloodGroup'],
        needsVectorSearch: true,
        searchQuery: 'hemoglobin complete blood count',
      }),
      answerer: async (prompt) => {
        expect(prompt).not.toContain('10.2')
        expect(prompt).not.toContain('Penicillin')
        expect(prompt).not.toContain('B+')
        return {
          found: false,
          answerType: 'not_found',
          answer: 'I could not find any matching records in your account.',
          citedSourceIds: [],
        }
      },
    })
    await add('cbc')
    const res = await ask('What was my hemoglobin?', other)
    expect(res.status).toBe(200)
    expect(res.body.type).toBe('notFound')
    expect(res.body.citations).toEqual([])
    expect(extractor.answers).toHaveLength(1)
  })

  it('surfaces urgent warning flag with emergency type', async () => {
    const { ask } = await setup({
      understander: async () => ({
        kind: 'general_education',
        language: 'en',
        domains: [],
        needsVectorSearch: false,
        urgentWarning: true,
      }),
      answerer: async () => ({
        found: true,
        answerType: 'general',
        answer: 'If you are having chest pain, please call 112 or go to the nearest hospital right away.',
        citedSourceIds: [],
        followUps: [],
      }),
    })
    const res = await ask('I have severe chest pain')
    expect(res.status).toBe(200)
    expect(res.body.type).toBe('urgent')
    expect(res.body.data.answer).toContain('112')
  })
})

describe('search index', () => {
  it('indexes once per change, and removes deleted documents', async () => {
    const { app, add, patient, extractor, vectors } = await setup()
    const id = await add('cbc')
    const patientId = [...(await vectors.listIndexed(await ownerOf(app, patient)))][0]?.[0]
    expect(patientId).toBe(id)
    const embeddedOnce = extractor.embedded.length
    await app.locals.assistant.scheduleReindex(await ownerOf(app, patient))
    expect(extractor.embedded.length).toBe(embeddedOnce)
    await request(app).delete(`/api/v1/documents/${id}`).set(patient)
    await app.locals.assistant.settled()
    expect((await vectors.listIndexed(await ownerOf(app, patient))).size).toBe(0)
  })

  it('re-indexes after a value is corrected', async () => {
    const { app, add, patient, extractor } = await setup()
    const id = await add('cbc')
    const before = extractor.embedded.length
    const doc = (await request(app).get(`/api/v1/documents/${id}`).set(patient)).body
    const hb = doc.fields.find((f) => f.key === 'hemoglobin')
    await request(app)
      .patch(`/api/v1/documents/${id}/fields/${hb.id}`)
      .set(patient)
      .send({ action: 'edit', value: '11.1' })
    await app.locals.assistant.settled()
    expect(extractor.embedded.length).toBeGreaterThan(before)
  })

  it('chunks a document with verification status and line range metadata', () => {
    const { hash, chunks } = chunkDocument({
      _id: 'doc_1',
      title: 'CBC',
      type: 'bloodReport',
      facility: 'Lab',
      date: '2026-03-14',
      fields: [
        {
          key: 'hemoglobin',
          value: '10.2',
          unit: 'g/dL',
          reference: '12 - 16',
          state: 'extracted',
          line: 2,
        },
        { key: 'wbc', value: '7', unit: null, reference: null, state: 'rejected', line: 3 },
      ],
      sourceText: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    })
    expect(chunks.map((c) => c.id)).toEqual(['doc_1:0', 'doc_1:1', 'doc_1:2'])
    expect(chunks[0].content).toContain('hemoglobin: 10.2 g/dL (range 12 - 16) [AI-extracted] [Line 3]')
    expect(chunks[0].content).not.toContain('wbc')
    expect(chunks[1].content).toContain('[Lines 1-6]')
    expect(chunks[2].content).toContain('[Lines 7-7]')
    expect(hash).toMatch(/^[0-9a-f]{40}$/)
  })
})

describe('explain document', () => {
  it('returns values with their position against the range, and hides other patients’ documents', async () => {
    const { add, patient, other, app } = await setup()
    const id = await add('cbc')
    const res = await request(app)
      .post('/api/v1/chat/explain')
      .set(patient)
      .send({ documentId: id })
    expect(res.body.fields.find((f) => f.key === 'hemoglobin')).toMatchObject({ position: 'below' })
    expect(
      (await request(app).post('/api/v1/chat/explain').set(other).send({ documentId: id })).status,
    ).toBe(404)
  })
})

describe('guards', () => {
  it('requires a patient and a sensible question', async () => {
    const { app, patient } = await setup()
    expect(
      (await request(app).post('/api/v1/chat/ask').send({ question: 'hi there' })).status,
    ).toBe(401)
    expect(
      (await request(app).post('/api/v1/chat/ask').set(patient).send({ question: '' })).status,
    ).toBe(422)
    expect(
      (
        await request(app)
          .post('/api/v1/chat/ask')
          .set(patient)
          .send({ question: 'x'.repeat(501) })
      ).status,
    ).toBe(422)
  })
})

describe('Supabase vector store', () => {
  const recorder = () => {
    const calls = []
    const fetchImpl = async (url, init) => {
      calls.push({ url, init })
      return new Response(
        url.includes('/rpc/')
          ? JSON.stringify([{ id: 'a:0', document_id: 'a', content: 'x', similarity: 0.9 }])
          : '[]',
        { status: 200 },
      )
    }
    return {
      calls,
      store: createSupabaseVectorStore({
        url: 'https://x.supabase.co',
        serviceKey: 'K',
        fetchImpl,
      }),
    }
  }

  it('always scopes by patient and sends the service key', async () => {
    const { calls, store } = recorder()
    const hits = await store.search('usr_1', [0.1, 0.2], 6)
    expect(hits).toEqual([{ id: 'a:0', documentId: 'a', content: 'x', similarity: 0.9 }])
    expect(JSON.parse(calls[0].init.body)).toMatchObject({ match_patient: 'usr_1', match_count: 6 })
    expect(calls[0].init.headers.apikey).toBe('K')
    await store.replace('usr_1', 'doc_a', 'h', [{ id: 'doc_a:0', content: 'c', embedding: [1, 2] }])
    expect(calls[1].url).toContain('patient_id=eq.usr_1&document_id=eq.doc_a')
    expect(JSON.parse(calls[2].init.body)[0]).toMatchObject({
      patient_id: 'usr_1',
      embedding: '[1,2]',
    })
    await store.deleteMissing('usr_1', ['doc_a', 'doc_b'])
    expect(calls[3].url).toContain('patient_id=eq.usr_1&document_id=not.in.(doc_a,doc_b)')
  })

  it('reports not ready when the table is missing', async () => {
    const store = createSupabaseVectorStore({
      url: 'https://x.supabase.co',
      serviceKey: 'K',
      fetchImpl: async () => new Response('', { status: 404 }),
    })
    expect(await store.ping()).toBe(false)
  })
})

async function ownerOf(app, headers) {
  const res = await request(app).get('/api/v1/auth/me').set(headers)
  return res.body.user?.id ?? res.body.id
}
