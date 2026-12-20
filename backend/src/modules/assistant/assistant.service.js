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
import { buildAnswer, resolveIntent, suggest } from './answers.js'
import { ANSWER_SYSTEM_PROMPT, GENERAL_SYSTEM_PROMPT, buildAnswerPrompt } from './prompt.js'

const TOP_K = 6
const MIN_SIMILARITY = 0.4

const NOT_FOUND = {
  type: 'notFound',
  data: { reason: 'notInRecords', topic: null },
  citations: [],
  uncertain: null,
  topic: null,
}
const UNAVAILABLE = { ...NOT_FOUND, data: { reason: 'unavailable', topic: null } }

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

  /** Everything the answer engine needs, read for this patient only. */
  async function context(patientId) {
    const [docs, profile, conflicts, processing] = await Promise.all([
      loadDocs(patientId),
      PatientProfile.findOne({ patientId }),
      Conflict.find({ patientId }),
      MedicalDocument.exists({ patientId, status: 'processing' }),
    ])
    return {
      docs: docs.map((d) => ({
        id: d._id,
        title: d.title,
        type: d.type,
        date: d.date,
        facility: d.facility,
        status: d.status,
        fields: d.fields,
      })),
      labs: labSeries(docs, { gender: profile?.gender }),
      medications: medicationsFrom(docs, conflicts),
      conditions: conditionsFrom(docs).map((c) => ({ ...c, documentId: String(c.documentId) })),
      allergies: (profile?.allergies ?? []).map(parseAllergy),
      profile: { bloodGroup: profile?.bloodGroup ?? null },
      hasProcessing: Boolean(processing),
    }
  }

  /** The reason an answer is missing, in words the patient can act on. */
  const emptyReason = (ctx) =>
    ctx.docs.length === 0 ? (ctx.hasProcessing ? 'processing' : 'noDocuments') : 'notInRecords'

  async function general(question, language) {
    try {
      const result = await ai.answer({
        system: GENERAL_SYSTEM_PROMPT,
        prompt: `Language: ${language}\nQuestion: ${question}`,
      })
      const answer = typeof result?.answer === 'string' ? result.answer.trim() : ''
      if (!answer || answer.length > 1500) return UNAVAILABLE
      return {
        type: 'general',
        data: { answer },
        citations: [],
        uncertain: null,
        topic: { type: 'general' },
      }
    } catch (err) {
      logger?.warn({ err: err.message }, 'general answer failed')
      return UNAVAILABLE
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

  async function fromRecords(question, patientId, language) {
    const excerpts = await retrieve(question, patientId)
    if (excerpts.length === 0) return NOT_FOUND
    let verdict = { ok: false }
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await ai.answer({
        system: ANSWER_SYSTEM_PROMPT,
        prompt: buildAnswerPrompt(question, excerpts, language),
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
      topic: { type: 'text' },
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

  async function ask(
    patientId,
    question,
    { intent: explicit, history = [], language = 'en' } = {},
  ) {
    const ctx = await context(patientId)
    const intent = resolveIntent(question, { explicit, history })

    const fromSearch = async () => {
      try {
        const found = await fromRecords(question, patientId, language)
        return found.type === 'notFound' ? null : found
      } catch (err) {
        // Search or the model being down must not break the page: say so, never guess.
        logger?.warn({ err: err.message }, 'record search failed')
        return UNAVAILABLE
      }
    }

    let result
    if (intent.type === 'general') {
      result = await general(question, language)
    } else if (intent.type === 'retrieval') {
      result = (await fromSearch()) ?? {
        ...NOT_FOUND,
        data: { reason: emptyReason(ctx), topic: null },
      }
    } else {
      result = buildAnswer(intent, ctx)
      // The records hold no structured answer: the document text itself may still have one.
      if (
        result.type === 'notFound' &&
        !explicit &&
        ctx.docs.length > 0 &&
        intent.type !== 'bloodGroup'
      ) {
        const searched = await fromSearch()
        if (searched && searched.type !== 'notFound') result = searched
      }
    }
    return { ...result, suggestions: suggest(result, ctx, history) }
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
