import { unknownNumbers } from '../../ai/explain/explain.js'
import { chunkDocument } from '../../ai/retrieval/chunker.js'
import { AppError, notFound } from '../../lib/errors.js'
import { MedicalDocument } from '../documents/document.model.js'
import { Conflict } from '../health/conflict.model.js'
import { labReference, parseRange, positionOf, readable } from '../health/derive.js'
import { PatientProfile } from '../profile/profile.model.js'
import { buildEvidence, buildRecordCatalog } from './evidence.js'
import {
  ANSWER_SYSTEM_PROMPT,
  UNDERSTAND_SYSTEM_PROMPT,
  buildAnswerPrompt,
  buildUnderstandPrompt,
} from './prompt.js'

const TOP_K = 6
const MIN_SIMILARITY = 0.35
const ALLOWED_KINDS = new Set([
  'patient_records',
  'general_education',
  'mixed',
  'clarification_needed',
])
const ALLOWED_DOMAINS = new Set([
  'profile',
  'bloodGroup',
  'allergies',
  'labs',
  'medications',
  'conditions',
  'hospitalVisits',
  'documents',
  'conflicts',
  'missingInfo',
])
const ALLOWED_LANGS = new Set(['en', 'hi', 'mr'])

function normaliseHistory(history) {
  if (!Array.isArray(history)) return []
  return history
    .slice(-8)
    .map((item) => {
      if (typeof item === 'object' && item && typeof item.text === 'string') {
        const text = item.text.trim().slice(0, 600)
        if (!text) return null
        return { role: item.role === 'assistant' ? 'assistant' : 'user', text }
      }
      // Backward compatibility with legacy topic tags ({ type, key }).
      if (typeof item === 'object' && item && typeof item.type === 'string') {
        return {
          role: 'assistant',
          text: `Previous topic: ${item.type}${item.key ? ` (${item.key})` : ''}`,
        }
      }
      return null
    })
    .filter(Boolean)
}

function normalisePlan(raw, fallbackLanguage, question) {
  const kind = ALLOWED_KINDS.has(raw?.kind) ? raw.kind : 'patient_records'
  const language = ALLOWED_LANGS.has(raw?.language) ? raw.language : fallbackLanguage
  const domains = Array.isArray(raw?.domains)
    ? [...new Set(raw.domains.filter((d) => ALLOWED_DOMAINS.has(d)))]
    : []
  const labKeys = Array.isArray(raw?.labKeys)
    ? [...new Set(raw.labKeys.filter((k) => typeof k === 'string'))]
    : []
  const medicationTerms = Array.isArray(raw?.medicationTerms)
    ? raw.medicationTerms.filter((m) => typeof m === 'string' && m.trim()).slice(0, 8)
    : []
  const needsVectorSearch =
    kind !== 'general_education' &&
    kind !== 'clarification_needed' &&
    (raw?.needsVectorSearch !== false || domains.length === 0)
  return {
    kind,
    language,
    domains,
    labKeys,
    medicationTerms,
    compareHistory: Boolean(raw?.compareHistory),
    needsVectorSearch,
    searchQuery:
      typeof raw?.searchQuery === 'string' && raw.searchQuery.trim()
        ? raw.searchQuery.trim().slice(0, 240)
        : question,
    clarificationQuestion:
      typeof raw?.clarificationQuestion === 'string' && raw.clarificationQuestion.trim()
        ? raw.clarificationQuestion.trim().slice(0, 300)
        : null,
    urgentWarning: Boolean(raw?.urgentWarning),
  }
}

function validateAnswer({ raw, sources, plan, question, history }) {
  const answer = typeof raw?.answer === 'string' ? raw.answer.trim() : ''
  if (!answer || answer.length > 2500) {
    return { ok: false, retry: true, reason: 'Answer must be a non-empty string under 2500 characters.' }
  }

  const validSourceIds = new Set(sources.map((s) => s.id))
  const citedSourceIds = [
    ...new Set(
      (Array.isArray(raw?.citedSourceIds) ? raw.citedSourceIds : []).filter((id) =>
        validSourceIds.has(id),
      ),
    ),
  ]

  const answerType =
    ['records', 'general', 'mixed', 'clarification', 'not_found'].includes(raw?.answerType)
      ? raw.answerType
      : raw?.found === false
        ? 'not_found'
        : plan.kind === 'general_education'
          ? 'general'
          : plan.kind === 'mixed'
            ? 'mixed'
            : plan.kind === 'clarification_needed'
              ? 'clarification'
              : 'records'

  // Patient-specific factual claims must cite retrieved evidence and not invent numbers.
  if (answerType === 'records' && raw?.found !== false && sources.length > 0) {
    if (citedSourceIds.length === 0) {
      return {
        ok: false,
        retry: true,
        reason: 'Cite at least one <source> id in citedSourceIds for patient-record answers.',
      }
    }
    const allowedNumbersText = [
      ...sources.map((s) => s.content),
      question,
      ...history.map((h) => h.text),
      plan.urgentWarning ? '112' : '',
    ].join('\n')
    const invented = unknownNumbers(answer, allowedNumbersText)
    if (invented.length > 0) {
      return {
        ok: false,
        retry: true,
        reason: `Remove or fix numbers not found in the retrieved sources: ${invented.join(', ')}.`,
      }
    }
  }

  const followUps = Array.isArray(raw?.followUps)
    ? raw.followUps
        .filter((q) => typeof q === 'string' && q.trim().length > 2)
        .map((q) => q.trim().slice(0, 140))
        .slice(0, 3)
    : []

  const uncertaintyNote =
    typeof raw?.uncertaintyNote === 'string' && raw.uncertaintyNote.trim()
      ? raw.uncertaintyNote.trim().slice(0, 300)
      : null

  return {
    ok: true,
    found: raw?.found !== false && answerType !== 'not_found',
    answerType,
    answer,
    citedSourceIds: answerType === 'general' ? [] : citedSourceIds,
    uncertaintyNote,
    followUps,
  }
}

function buildCitations(sources, citedSourceIds) {
  const bySource = new Map()
  for (const s of sources) {
    if (!citedSourceIds.includes(s.id)) continue
    const key = s.kind === 'passport' ? 'passport' : s.documentId
    if (!key) continue
    if (!bySource.has(key)) {
      bySource.set(key, {
        kind: s.kind,
        ...(s.documentId ? { documentId: s.documentId } : {}),
        title: s.title,
        date: s.date,
        ...(s.lineRange ? { lineRange: s.lineRange } : {}),
        ...(s.page != null ? { page: s.page } : {}),
      })
    } else if (!bySource.get(key).lineRange && s.lineRange) {
      bySource.get(key).lineRange = s.lineRange
    }
  }
  return [...bySource.values()]
}

export function createAssistantService({ ai, vectors, logger }) {
  const pending = new Set()
  const chains = new Map() // patientId -> promise: one indexing run at a time per patient

  const loadDocs = async (patientId) => readable(await MedicalDocument.find({ patientId }))

  // ---- indexing (pgvector with hash-based embedding cache) ----------------------------------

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

  // ---- semantic vector retrieval ------------------------------------------------------------

  async function retrievePassages(query, patientId) {
    try {
      const [embedding] = await ai.embed([query], 'RETRIEVAL_QUERY')
      const hits = await vectors.search(patientId, embedding, TOP_K)
      return hits.filter((h) => h.similarity >= MIN_SIMILARITY)
    } catch (err) {
      // Embedding/vector failure should degrade to structured records rather than failing outright.
      logger?.warn({ err: err.message }, 'vector retrieval skipped')
      return []
    }
  }

  const unavailableError = () =>
    new AppError(
      503,
      'The AI assistant is temporarily unavailable. Please try again in a moment.',
      'AI_UNAVAILABLE',
    )

  // ---- unified Gemini-powered assistant pipeline --------------------------------------------

  async function ask(patientId, question, { history: rawHistory = [], language: reqLang } = {}) {
    const [docs, profile, conflicts, processing] = await Promise.all([
      loadDocs(patientId),
      PatientProfile.findOne({ patientId }),
      Conflict.find({ patientId }),
      MedicalDocument.exists({ patientId, status: 'processing' }),
    ])
    const hasProcessing = Boolean(processing)
    const preferredLanguage = ALLOWED_LANGS.has(reqLang)
      ? reqLang
      : ALLOWED_LANGS.has(profile?.preferredLanguage)
        ? profile.preferredLanguage
        : 'en'
    const history = normaliseHistory(rawHistory)
    const catalog = buildRecordCatalog({ docs, profile, conflicts, hasProcessing })

    // Step 1: Understand the patient's question semantically via Gemini.
    let plan
    try {
      const rawPlan = await ai.understand({
        system: UNDERSTAND_SYSTEM_PROMPT,
        prompt: buildUnderstandPrompt({ question, history, catalog, preferredLanguage }),
      })
      plan = normalisePlan(rawPlan, preferredLanguage, question)
    } catch (err) {
      logger?.warn({ err: err.message, code: err.code }, 'question understanding failed')
      throw unavailableError()
    }

    // Step 2: Retrieve targeted structured records + conditional pgvector passages.
    const passages =
      plan.needsVectorSearch && docs.length > 0
        ? await retrievePassages(plan.searchQuery, patientId)
        : []

    const sources =
      plan.kind === 'general_education'
        ? []
        : buildEvidence({ plan, docs, profile, conflicts, hasProcessing, passages })

    // Step 3: Generate contextual answer via Gemini + validate grounding & citations.
    const basePrompt = buildAnswerPrompt({
      question,
      plan,
      sources,
      catalog,
      history,
      language: plan.language,
      hasProcessing,
    })

    let verdict = null
    let hint = ''
    for (let attempt = 0; attempt < 2; attempt++) {
      let rawAnswer
      try {
        rawAnswer = await ai.answer({
          system: ANSWER_SYSTEM_PROMPT,
          prompt: `${basePrompt}${hint}`,
        })
      } catch (err) {
        logger?.warn({ err: err.message, code: err.code }, 'answer generation failed')
        throw unavailableError()
      }
      const check = validateAnswer({ raw: rawAnswer, sources, plan, question, history })
      if (check.ok) {
        verdict = check
        break
      }
      hint = `\n\nCORRECTION NEEDED: ${check.reason}`
    }

    if (!verdict) {
      logger?.warn('answer validation failed after retry')
      throw unavailableError()
    }

    const citations = buildCitations(sources, verdict.citedSourceIds)
    const usedSources = sources.filter((s) => verdict.citedSourceIds.includes(s.id))
    const uncertain = usedSources.some((s) => s.verification === 'conflict')
      ? 'conflict'
      : usedSources.some((s) => s.verification === 'ai_extracted' || s.verification === 'mixed')
        ? 'unconfirmed'
        : null

    const responseType = plan.urgentWarning
      ? 'urgent'
      : verdict.answerType === 'general'
        ? 'general'
        : verdict.answerType === 'mixed'
          ? 'mixed'
          : verdict.answerType === 'clarification'
            ? 'clarification'
            : !verdict.found
              ? 'notFound'
              : 'text'

    return {
      type: responseType,
      language: plan.language,
      data: {
        answer: verdict.answer,
        ...(responseType === 'notFound'
          ? {
              reason:
                docs.length === 0 ? (hasProcessing ? 'processing' : 'noDocuments') : 'notInRecords',
            }
          : {}),
      },
      citations,
      uncertain,
      uncertaintyNote: verdict.uncertaintyNote,
      suggestions: verdict.followUps,
      topic: { type: responseType },
    }
  }

  // ---- document explainer (structured read for the Explain tab) -----------------------------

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
