import { profileOf } from './profile.handlers'
import { db } from '@/mocks/fixtures'
import {
  LABS,
  conditionsFrom,
  conflictsOf,
  documentsOf,
  labSeries,
  medicationsFrom,
  positionOf,
} from '@/mocks/fixtures/derive'
import { buildAnswer, resolveIntent, suggest } from '@/mocks/fixtures/answers'
import { ApiError } from './ApiError'
import { register } from './router'

const patient = (auth) => {
  if (!auth.user?.id) throw new ApiError(401, 'Sign in to continue.', 'UNAUTHENTICATED')
  return auth.user
}

register('GET', '/patient/passport', ({ auth }) => {
  const user = patient(auth)
  const documents = documentsOf(user.id)
  const conflicts = conflictsOf(user.id)

  const labs = labSeries(documents).map((lab) => {
    const latest = lab.readings[lab.readings.length - 1]
    return {
      key: lab.key,
      unit: lab.unit,
      reference: lab.reference,
      latest,
      position: positionOf(latest.value, lab.reference),
    }
  })

  return {
    patient: { name: user.name, email: user.email },
    profile: profileOf(user.id),
    generatedAt: new Date().toISOString(),
    allergies: db.allergiesByPatient[user.id] ?? [],
    medications: medicationsFrom(documents, conflicts),
    conditions: conditionsFrom(documents),
    labs,
    openFlags: conflicts.filter((c) => c.status === 'open').length,
    documentCount: documents.length,
  }
})

// ---- Assistant ------------------------------------------------------------------------------
// A stand-in for the retrieval pipeline. It uses the same answer engine as the server
// (mocks/fixtures/answers.js is a copy of backend/src/modules/assistant/answers.js), so the demo
// behaves like the real thing: answers come only from the patient's own records.

register(
  'POST',
  '/chat/ask',
  ({ auth, body }) => {
    const user = patient(auth)
    const question = String(body.question ?? '').trim()
    if (!question) throw new ApiError(422, 'Ask a question first.', 'VALIDATION')
    const all = db.documentsByPatient[user.id] ?? []
    const documents = documentsOf(user.id)
    const ctx = {
      docs: documents,
      labs: labSeries(documents),
      medications: medicationsFrom(documents, conflictsOf(user.id)),
      conditions: conditionsFrom(documents),
      allergies: db.allergiesByPatient[user.id] ?? [],
      profile: { bloodGroup: profileOf(user.id)?.bloodGroup ?? null },
      hasProcessing: all.length > documents.length,
    }
    const history = Array.isArray(body.history) ? body.history : []
    const intent = resolveIntent(question, { explicit: body.intent, history })
    let result = buildAnswer(intent, ctx)
    if (!result && intent.type === 'general') {
      result = { type: 'general', data: null, citations: [], uncertain: null, topic: null }
    }
    if (!result) {
      // General or free-text questions need a language model, which the demo does not have.
      result = {
        type: 'notFound',
        data: { reason: documents.length ? 'notInRecords' : 'noDocuments', topic: null },
        citations: [],
        uncertain: null,
        topic: null,
      }
    }
    return { ...result, suggestions: suggest(result, ctx, history) }
  },
  { latency: 900 },
)

const parseRange = (text) => {
  const m = /([\d.]+)\s*[–-]\s*([\d.]+)/.exec(text ?? '')
  return m ? { low: Number(m[1]), high: Number(m[2]) } : null
}

register('POST', '/chat/explain', ({ auth, body }) => {
  const user = patient(auth)
  const doc = documentsOf(user.id).find((d) => d.id === body.documentId)
  if (!doc) throw new ApiError(404, 'Document not found.', 'NOT_FOUND')
  return {
    documentId: doc.id,
    title: doc.title,
    type: doc.type,
    date: doc.date,
    sourceText: doc.sourceText,
    fields: doc.fields
      .filter((f) => f.state !== 'rejected')
      .map((f) => {
        const range = parseRange(f.reference) ?? LABS.find((l) => l.key === f.key)?.reference
        const numeric = Number(f.value)
        return {
          key: f.key,
          value: f.value,
          unit: f.unit,
          reference: f.reference,
          position:
            range && f.value !== null && Number.isFinite(numeric)
              ? positionOf(numeric, range)
              : null,
          confidence: f.confidence,
          state: f.state,
          line: f.line,
        }
      }),
  }
})
