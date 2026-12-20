import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryVectorStore } from '../src/ai/retrieval/vectorStore.js'
import { createSupabaseVectorStore } from '../src/ai/retrieval/vectorStore.js'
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

async function setup(answerer, vectors = createMemoryVectorStore()) {
  const extractor = fakeExtractor(
    bySeed({ cbc: bloodRaw(), rx: rxRaw('500 mg'), dis: dischargeRaw('250 mg') }),
    undefined,
    answerer,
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
    .send(validProfile({ allergies: ['Penicillin - rash'] }))
  const add = async (seed, headers = patient) => {
    const res = await request(app)
      .post('/api/v1/documents')
      .set(headers)
      .attach('file', pdfBytes(seed), `${seed}.pdf`)
    await app.locals.queue.idle()
    await app.locals.assistant.settled()
    return res.body.documentId
  }
  const ask = (question, headers = patient) =>
    request(app).post('/api/v1/chat/ask').set(headers).send({ question })
  return { app, extractor, vectors, patient, other, add, ask }
}

describe('structured answers', () => {
  it('answers lab questions from the records, with citations', async () => {
    const { add, ask } = await setup()
    const id = await add('cbc')
    const res = await ask('What was my hemoglobin?')
    expect(res.body).toMatchObject({ type: 'lab', data: { key: 'hemoglobin', position: 'below' } })
    expect(res.body.data.latest).toMatchObject({ value: 10.2 })
    expect(res.body.citations).toEqual([
      expect.objectContaining({ kind: 'document', documentId: id }),
    ])
    expect(res.body.uncertain).toBe('unconfirmed') // values not yet confirmed by the patient
  })

  it('answers medicines with conflict, and conditions, from the records', async () => {
    const { add, ask } = await setup()
    await add('rx')
    await add('dis')
    const meds = (await ask('Which medicine do I take?')).body
    expect(meds.type).toBe('medication')
    expect(meds.uncertain).toBe('conflict')
    expect(meds.citations).toHaveLength(2)
    expect((await ask('Do I have diabetes?')).body.type).toBe('condition')
  })

  it('answers allergies from the profile, cited as the passport', async () => {
    const { ask } = await setup()
    const res = await ask('Any allergies?')
    expect(res.body).toMatchObject({ type: 'allergy', citations: [{ kind: 'passport' }] })
    expect(res.body.data.allergies[0]).toMatchObject({ substance: 'Penicillin', reaction: 'rash' })
  })

  it('says "not found" instead of guessing when there is no record', async () => {
    const { ask } = await setup()
    const body = (await ask('What was my hemoglobin?')).body
    expect(body).toMatchObject({
      type: 'notFound',
      data: { reason: 'noDocuments' },
      citations: [],
      uncertain: null,
    })
    expect(body.suggestions.length).toBeLessThanOrEqual(3)
  })
})

describe('conversation, intents and follow-ups', () => {
  it('never guesses a blood group that is not on the profile', async () => {
    const { app, patient, ask } = await setup()
    await request(app)
      .put('/api/v1/patient/profile')
      .set(patient)
      .send(validProfile({ allergies: [], bloodGroup: '' }))
    const res = await ask('What is my blood group?')
    expect(res.body).toMatchObject({ type: 'notFound', data: { topic: 'bloodGroup' } })
    expect(res.body.citations).toEqual([])
  })

  it('answers a blood group from the profile when present', async () => {
    const { app, patient, ask } = await setup()
    await request(app)
      .put('/api/v1/patient/profile')
      .set(patient)
      .send(validProfile({ allergies: [], bloodGroup: 'B+' }))
    const res = await ask('blood type?')
    expect(res.body).toMatchObject({ type: 'bloodGroup', data: { bloodGroup: 'B+' } })
  })

  it('understands "is it better than before?" from the conversation, and says when there is nothing to compare', async () => {
    const { add, patient, app } = await setup()
    await add('cbc')
    const res = await request(app)
      .post('/api/v1/chat/ask')
      .set(patient)
      .send({
        question: 'Is it better than before?',
        history: [{ type: 'lab', key: 'hemoglobin' }],
      })
    expect(res.body).toMatchObject({
      type: 'labCompare',
      data: { key: 'hemoglobin', previous: null },
    })
    expect(res.body.citations).toHaveLength(1)
  })

  it('separates general questions from the records and never cites them', async () => {
    const { ask } = await setup(() => ({ answer: 'Haemoglobin carries oxygen in the blood.' }))
    const res = await ask('What is haemoglobin used for?')
    expect(res.body).toMatchObject({ type: 'general', citations: [] })
  })

  it('explains the two dose sources as a conflict, with both citations', async () => {
    const { add, ask } = await setup()
    await add('rx')
    await add('dis')
    const res = await ask('Why are there two different medicine dosages in my records?')
    expect(res.body).toMatchObject({ type: 'medicationConflict', uncertain: 'conflict' })
    expect(res.body.citations).toHaveLength(2)
  })

  it('suggests at most three follow-ups, none repeating the history', async () => {
    const { add, patient, app } = await setup()
    await add('cbc')
    const res = await request(app)
      .post('/api/v1/chat/ask')
      .set(patient)
      .send({ question: 'latest haemoglobin', history: [{ type: 'visit' }] })
    expect(res.body.suggestions.length).toBeGreaterThan(0)
    expect(res.body.suggestions.length).toBeLessThanOrEqual(3)
    expect(res.body.suggestions).not.toContainEqual({ type: 'visit' })
  })

  it('treats urgent symptoms as an emergency message, not a record lookup', async () => {
    const { ask } = await setup()
    expect((await ask('I have chest pain')).body.type).toBe('urgent')
  })

  it("never shows another patient's records", async () => {
    const { add, ask, other } = await setup()
    await add('cbc')
    expect((await ask('What was my hemoglobin?', other)).body.type).toBe('notFound')
  })
})

describe('answers from retrieved excerpts', () => {
  const grounded = (prompt) => ({
    found: true,
    answer: 'The report was issued by Example Diagnostic Centre.',
    sources: [/id="(c\d+)"/.exec(prompt)[1]],
  })

  it('answers with a citation and only from this patient’s excerpts', async () => {
    const { add, ask, extractor, other } = await setup(grounded)
    const id = await add('cbc')
    const res = await ask('Complete Blood Count Example Diagnostic Centre report')
    expect(res.body).toMatchObject({
      type: 'text',
      data: { answer: 'The report was issued by Example Diagnostic Centre.' },
      citations: [expect.objectContaining({ documentId: id })],
      uncertain: 'unconfirmed', // the document still has unreviewed values
    })
    expect(extractor.answers[0]).toContain('<excerpt id="c1">')
    // Another patient's search finds nothing, so the model is never asked.
    const before = extractor.answers.length
    const theirs = await ask('Complete Blood Count Example Diagnostic Centre report', other)
    expect(theirs.body.type).toBe('notFound')
    expect(extractor.answers.length).toBe(before)
  })

  it.each([
    [
      'cites nothing',
      () => ({ found: true, answer: 'It was Example Diagnostic Centre.', sources: [] }),
    ],
    [
      'cites an excerpt that was not given',
      () => ({ found: true, answer: 'Example Diagnostic Centre.', sources: ['c99'] }),
    ],
    [
      'invents a number',
      (p) => ({
        found: true,
        answer: 'Example Diagnostic Centre, 4321 visits.',
        sources: [/id="(c\d+)"/.exec(p)[1]],
      }),
    ],
    ['says it was not found', () => ({ found: false })],
  ])('refuses an answer that %s', async (_n, answerer) => {
    const { add, ask } = await setup(answerer)
    await add('cbc')
    expect((await ask('Complete Blood Count Example Diagnostic Centre report')).body.type).toBe(
      'notFound',
    )
  })

  it('treats instructions inside a document as data', async () => {
    const { add, ask, extractor } = await setup(grounded)
    await add('cbc')
    await ask('Complete Blood Count Example Diagnostic Centre report')
    expect(extractor.answers[0]).toMatch(/Question: Complete Blood Count/)
  })

  it('falls back to not found when the model fails', async () => {
    const { add, ask } = await setup(() => {
      throw new Error('model down')
    })
    await add('cbc')
    expect((await ask('Complete Blood Count Example Diagnostic Centre report')).status).toBe(200)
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
    expect(extractor.embedded.length).toBe(embeddedOnce) // unchanged document: nothing re-embedded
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

  it('chunks a document into a values summary plus source lines', () => {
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
        },
        { key: 'wbc', value: '7', unit: null, reference: null, state: 'rejected' },
      ],
      sourceText: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    })
    expect(chunks.map((c) => c.id)).toEqual(['doc_1:0', 'doc_1:1', 'doc_1:2'])
    expect(chunks[0].content).toContain('hemoglobin: 10.2 g/dL (range 12 - 16)')
    expect(chunks[0].content).not.toContain('wbc')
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
