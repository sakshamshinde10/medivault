import { unknownNumbers } from '../../ai/explain/explain.js'
import { chunkDocument } from '../../ai/retrieval/chunker.js'
import { notFound } from '../../lib/errors.js'
import { MedicalDocument } from '../documents/document.model.js'
import { Conflict } from '../health/conflict.model.js'
import {
  conditionsFrom,
  labReference,
  labSeries,
  medicationsFrom,
  parseRange,
  positionOf,
  readable,
} from '../health/derive.js'
import { parseAllergy } from '../health/health.service.js'
import { PatientProfile } from '../profile/profile.model.js'
import { ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from './prompt.js'

const TOP_K = 6
const MIN_SIMILARITY = 0.4

// Questions that map to structured records are answered straight from them: exact and cited.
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

const NOT_FOUND = { type: 'notFound', data: null, citations: [], uncertain: null }

export function createAssistantService({ ai, vectors, logger }) {
  const pending = new Set()
  const chains = new Map() // patientId -> promise: one indexing run at a time per patient

  const loadDocs = async (patientId) => readable(await MedicalDocument.find({ patientId }))

  // ---- indexing -----------------------------------------------------------------------------

  async function reindexNow(patientId) {
    const docs = await loadDocs(patientId)
    const existing = await vectors.listIndexed(patientId)
    for (const doc of docs) {
      const { hash, chunks } = chunkDocument(doc)
      if (existing.get(doc._id) === hash) continue
      const embeddings = await ai.embed(
        chunks.map((c) => c.content),
        'RETRIEVAL_DOCUMENT',
      )
      await vectors.replace(
        patientId,
        doc._id,
        hash,
        chunks.map((c, i) => ({ ...c, embedding: embeddings[i] })),
      )
    }
    await vectors.deleteMissing(
      patientId,
      docs.map((d) => d._id),
    )
  }

  /** Brings the search index in line with the documents. Runs in the background; never throws. */
  function scheduleReindex(patientId) {
    const run = (chains.get(patientId) ?? Promise.resolve())
      .then(() => reindexNow(patientId))
      .catch((err) => logger?.warn({ err: err.message }, 'search index update failed'))
    chains.set(patientId, run)
    pending.add(run)
    run.finally(() => {
      pending.delete(run)
      if (chains.get(patientId) === run) chains.delete(patientId)
    })
    return run
  }
  const settled = () => Promise.all([...pending])

  // ---- structured answers -------------------------------------------------------------------

  async function structured(type, question, patientId) {
    const docs = await loadDocs(patientId)
    const titleOf = new Map(docs.map((d) => [d._id, d]))
    const cite = (documentId) => {
      const d = titleOf.get(documentId)
      return d ? { kind: 'document', documentId, title: d.title, date: d.date } : null
    }
    const citations = (ids) => [...new Set(ids)].map(cite).filter(Boolean)

    if (type === 'allergy') {
      const profile = await PatientProfile.findOne({ patientId })
      const allergies = (profile?.allergies ?? []).map(parseAllergy)
      if (allergies.length === 0) return NOT_FOUND
      return { type, data: { allergies }, citations: [{ kind: 'passport' }], uncertain: null }
    }
    if (type === 'lab') {
      const profile = await PatientProfile.findOne({ patientId })
      const lab = labSeries(docs, { gender: profile?.gender }).find(
        (l) => l.key === labKeyFor(question),
      )
      if (!lab) return NOT_FOUND
      const latest = lab.readings.at(-1)
      return {
        type,
        data: { ...lab, position: positionOf(latest.value, lab.reference) },
        citations: citations(lab.readings.map((r) => r.documentId)),
        uncertain: lab.readings.some((r) => !r.verified) ? 'unconfirmed' : null,
      }
    }
    if (type === 'medication') {
      const medications = medicationsFrom(docs, await Conflict.find({ patientId }))
      if (medications.length === 0) return NOT_FOUND
      const doses = medications.flatMap((m) => m.doses)
      return {
        type,
        data: { medications },
        citations: citations(doses.map((d) => d.documentId)),
        uncertain: medications.some((m) => m.conflict)
          ? 'conflict'
          : doses.some((d) => !d.verified)
            ? 'unconfirmed'
            : null,
      }
    }
    const conditions = conditionsFrom(docs)
    if (conditions.length === 0) return NOT_FOUND
    return {
      type: 'condition',
      data: { conditions },
      citations: citations(conditions.map((c) => c.documentId)),
      uncertain: conditions.some((c) => !c.verified) ? 'unconfirmed' : null,
    }
  }

  // ---- retrieval answers --------------------------------------------------------------------

  async function retrieve(question, patientId) {
    const [embedding] = await ai.embed([question], 'RETRIEVAL_QUERY')
    const hits = await vectors.search(patientId, embedding, TOP_K)
    return hits
      .filter((h) => h.similarity >= MIN_SIMILARITY)
      .map((h, i) => ({ ...h, label: `c${i + 1}` }))
  }

  /** A model answer is accepted only if it cites what was retrieved and invents no numbers. */
  function check(result, excerpts) {
    if (!result?.found) return { ok: false }
    const answer = typeof result.answer === 'string' ? result.answer.trim() : ''
    const labels = new Set(excerpts.map((e) => e.label))
    const sources = (Array.isArray(result.sources) ? result.sources : []).filter((s) =>
      labels.has(s),
    )
    if (!answer || answer.length > 1200 || sources.length === 0) return { ok: false, retry: true }
    const invented = unknownNumbers(answer, excerpts.map((e) => e.content).join('\n'))
    if (invented.length) return { ok: false, retry: true }
    return { ok: true, answer, sources }
  }

  async function fromRecords(question, patientId) {
    const excerpts = await retrieve(question, patientId)
    if (excerpts.length === 0) return NOT_FOUND
    let verdict = { ok: false }
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await ai.answer({
        system: ANSWER_SYSTEM_PROMPT,
        prompt: buildAnswerPrompt(question, excerpts),
      })
      verdict = check(result, excerpts)
      if (verdict.ok || !verdict.retry) break
    }
    if (!verdict.ok) return NOT_FOUND

    const used = new Set(
      excerpts.filter((e) => verdict.sources.includes(e.label)).map((e) => e.documentId),
    )
    const docs = await MedicalDocument.find({ patientId })
    const cited = docs.filter((d) => used.has(d._id))
    return {
      type: 'text',
      data: { answer: verdict.answer },
      citations: cited.map((d) => ({
        kind: 'document',
        documentId: d._id,
        title: d.title,
        date: d.date,
      })),
      uncertain: cited.some((d) => d.status === 'needsReview') ? 'unconfirmed' : null,
    }
  }

  async function ask(patientId, question) {
    const intent = INTENTS.find((i) => i.test.test(question))
    if (intent) {
      const answer = await structured(intent.type, question, patientId)
      if (answer.type !== 'notFound') return answer
    }
    try {
      return await fromRecords(question, patientId)
    } catch (err) {
      // Search or the model being down must not break the page: say nothing was found.
      logger?.warn({ err: err.message }, 'record search failed')
      return NOT_FOUND
    }
  }

  // ---- document explainer -------------------------------------------------------------------

  async function explainDocument(patientId, documentId) {
    const doc = await MedicalDocument.findOne({ _id: documentId, patientId })
    if (!doc || ['processing', 'failed'].includes(doc.status)) throw notFound('Document not found.')
    const profile = await PatientProfile.findOne({ patientId })
    return {
      documentId: doc._id,
      title: doc.title,
      type: doc.type,
      date: doc.date,
      sourceText: doc.sourceText,
      fields: doc.fields
        .filter((f) => f.state !== 'rejected')
        .map((f) => {
          const range = parseRange(f.reference) ?? labReference(f.key, profile?.gender)
          const numeric = Number(f.value)
          return {
            key: f.key,
            value: f.value,
            unit: f.unit,
            reference: f.reference,
            position:
              range && f.value !== null && f.value !== '' && Number.isFinite(numeric)
                ? positionOf(numeric, range)
                : null,
            confidence: f.confidence,
            state: f.state,
            line: f.line,
          }
        }),
    }
  }

  return { ask, explainDocument, scheduleReindex, settled }
}
