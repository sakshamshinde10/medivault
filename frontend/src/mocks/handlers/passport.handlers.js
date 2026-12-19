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
// A stand-in for the retrieval pipeline. It answers only from the patient's own records and
// returns structured results with citations; the client words them, so every language works.

const INTENTS = [
  {
    type: 'lab',
    test: /hemoglobin|haemoglobin|anaemi|anemi|wbc|white blood|platelet|हीमोग्लोबिन|हिमोग्लोबिन|प्लेटलेट/i,
  },
  { type: 'medication', test: /metformin|medic|medicine|dose|tablet|drug|prescri|दवा|औषध|मात्रा/i },
  { type: 'allergy', test: /allerg|लर्जी/i },
  { type: 'condition', test: /diagnos|diabet|condition|sugar|निदान|मधुमेह/i },
]

const labKeyFor = (q) =>
  /platelet|प्लेटलेट/i.test(q) ? 'platelets' : /wbc|white blood/i.test(q) ? 'wbc' : 'hemoglobin'

const docCitation = (d) => ({
  kind: 'document',
  documentId: d.documentId,
  title: d.title,
  date: d.date,
})

const uniqueCitations = (list) => [
  ...new Map(list.map((c) => [c.documentId ?? c.kind, c])).values(),
]

const notFound = { type: 'notFound', data: null, citations: [], uncertain: null }

register(
  'POST',
  '/chat/ask',
  ({ auth, body }) => {
    const user = patient(auth)
    const question = String(body.question ?? '').trim()
    if (!question) throw new ApiError(422, 'Ask a question first.', 'VALIDATION')
    const documents = documentsOf(user.id)
    const titleOf = Object.fromEntries(documents.map((d) => [d.id, d.title]))
    const intent = INTENTS.find((i) => i.test.test(question))?.type

    if (intent === 'lab') {
      const lab = labSeries(documents).find((l) => l.key === labKeyFor(question))
      if (!lab) return notFound
      const latest = lab.readings[lab.readings.length - 1]
      return {
        type: 'lab',
        data: { ...lab, position: positionOf(latest.value, lab.reference) },
        citations: uniqueCitations(
          lab.readings.map((r) => docCitation({ ...r, title: titleOf[r.documentId] })),
        ),
        uncertain: lab.readings.some((r) => !r.verified) ? 'unconfirmed' : null,
      }
    }

    if (intent === 'medication') {
      const medications = medicationsFrom(documents, conflictsOf(user.id))
      if (medications.length === 0) return notFound
      const doses = medications.flatMap((m) => m.doses)
      return {
        type: 'medication',
        data: { medications },
        citations: uniqueCitations(doses.map(docCitation)),
        uncertain: medications.some((m) => m.conflict)
          ? 'conflict'
          : doses.some((d) => !d.verified)
            ? 'unconfirmed'
            : null,
      }
    }

    if (intent === 'allergy') {
      const allergies = db.allergiesByPatient[user.id] ?? []
      if (allergies.length === 0) return notFound
      return {
        type: 'allergy',
        data: { allergies },
        citations: [{ kind: 'passport' }],
        uncertain: null,
      }
    }

    if (intent === 'condition') {
      const conditions = conditionsFrom(documents)
      if (conditions.length === 0) return notFound
      return {
        type: 'condition',
        data: { conditions },
        citations: uniqueCitations(conditions.map(docCitation)),
        uncertain: conditions.some((c) => !c.verified) ? 'unconfirmed' : null,
      }
    }

    return notFound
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
