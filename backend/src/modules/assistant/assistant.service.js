import { unknownNumbers } from '../../ai/explain/explain.js'
import { chunkDocument } from '../../ai/retrieval/chunker.js'
import { AppError, notFound } from '../../lib/errors.js'
import { User } from '../auth/user.model.js'
import { MedicalDocument } from '../documents/document.model.js'
import { Conflict } from '../health/conflict.model.js'
import { labReference, parseRange, positionOf, readable } from '../health/derive.js'
import { PatientProfile } from '../profile/profile.model.js'
import { buildEvidence, buildRecordCatalog } from './evidence.js'
import { INTENT_SYSTEM, intentSchema, scopeResponse } from './intent.js'
import { ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from './prompt.js'
import { computeAssistantScore } from './scoring.js'

const TOP_K = 4
const MIN_SIMILARITY = 0.35
const ALLOWED_LANGS = new Set(['en', 'hi', 'mr'])

// Retrieval hints refine evidence selection after the semantic intent check.
function planRetrieval(question) {
  const allText = question.toLowerCase()
  const domains = new Set()
  const labKeys = []

  if (/blood\s*group|blood\s*type|ब्लड ग्रुप|रक्त ?गट|रक्त ?समूह/.test(allText)) domains.add('bloodGroup')
  if (/allerg|एलर्जी|ॲलर्जी|अलर्जी|ऍलर्जी/.test(allText)) domains.add('allergies')
  if (
    /hb|ha?emoglobin|wbc|white blood|platelet|blood\s*report|cbc|lab|test|हीमोग्लोबिन|हिमोग्लोबिन|प्लेटलेट/.test(
      allText,
    )
  ) {
    domains.add('labs')
    if (/hb|ha?emoglobin|हीमोग्लोबिन|हिमोग्लोबिन/.test(allText)) labKeys.push('hemoglobin')
    if (/wbc|white blood/.test(allText)) labKeys.push('wbc')
    if (/platelet|प्लेटलेट/.test(allText)) labKeys.push('platelets')
  }
  if (/medic|drug|tablet|dose|dosage|prescri|metformin|दवा|दवाई|औषध|मात्रा|गोळ/.test(allText)) {
    domains.add('medications')
  }
  if (/conflict|differ|disagree|two\s+dos|अलग|वेगळ/.test(allText)) {
    domains.add('conflicts')
    domains.add('medications')
  }
  if (/diagnos|condition|diabet|sugar|anaemi|anemi|निदान|आजार|बीमारी/.test(allText))
    domains.add('conditions')
  if (/hospital|admit|discharge|surgery|visit|अस्पताल|डिस्चार्ज|रुग्णालय/.test(allText)) {
    domains.add('hospitalVisits')
  }
  if (
    /how many|uploaded|documents?|files?|records?|pending|confirm|missing|incomplete|gap/.test(
      allText,
    )
  ) {
    domains.add('documents')
    domains.add('missingInfo')
  }
  if (domains.size === 0) {
    domains.add('labs')
    domains.add('medications')
    domains.add('conditions')
    domains.add('allergies')
    domains.add('bloodGroup')
    domains.add('documents')
  }

  const compareHistory =
    /compar|previous|earlier|before|trend|better|worse|change|पिछ|तुलना|पूर्वी|आधी/.test(allText)
  // Skip expensive embedding calls only for pure blood-group / allergies lookups.
  const profileOnly =
    domains.size > 0 &&
    [...domains].every((d) => d === 'bloodGroup' || d === 'allergies' || d === 'profile')

  return {
    domains: [...domains],
    labKeys,
    medicationTerms: [],
    compareHistory,
    needsVectorSearch: !profileOnly,
  }
}

function normaliseHistory(history) {
  if (!Array.isArray(history)) return []
  return history
    .slice(-6)
    .map((item) => {
      if (typeof item === 'object' && item && typeof item.text === 'string') {
        const text = item.text.trim().slice(0, 500)
        if (!text) return null
        return { role: item.role === 'assistant' ? 'assistant' : 'user', text }
      }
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

function validateAnswer({ raw, sources, plan }) {
  const answer = typeof raw?.answer === 'string' ? raw.answer.trim() : ''
  if (!answer || answer.length > 2500) {
    return {
      ok: false,
      retry: true,
      reason: 'Answer must be a non-empty string under 2500 characters.',
    }
  }

  const validSourceIds = new Set(sources.map((s) => s.id))
  const citedSourceIds = [
    ...new Set(
      (Array.isArray(raw?.citedSourceIds) ? raw.citedSourceIds : []).filter((id) =>
        validSourceIds.has(id),
      ),
    ),
  ]

  const answerType = ['records', 'general', 'mixed', 'clarification', 'not_found'].includes(
    raw?.answerType,
  )
    ? raw.answerType
    : raw?.found === false
      ? 'not_found'
      : plan.kind === 'general_education'
        ? 'general'
        : 'records'

  const withoutRecords = ['general_education', 'application'].includes(plan.kind)
  if (withoutRecords && !['general', 'clarification'].includes(answerType)) {
    return { ok: false, reason: 'Return a general answer without patient records.' }
  }
  if (!withoutRecords && answerType === 'general') {
    return {
      ok: false,
      reason: 'Answer from the provided records or say the information is missing.',
    }
  }
  if (['records', 'mixed'].includes(answerType) && raw?.found !== false) {
    if (citedSourceIds.length === 0) {
      return {
        ok: false,
        retry: true,
        reason: 'Cite at least one <source> id in citedSourceIds for patient-record answers.',
      }
    }
    const allowedNumbersText = sources
      .filter((s) => citedSourceIds.includes(s.id))
      .map((s) => s.content)
      .join('\n')
    const invented = unknownNumbers(answer, allowedNumbersText)
    if (invented.length > 0) {
      return {
        ok: false,
        retry: true,
        reason: `Remove numbers absent from the cited sources or cite their supporting evidence: ${invented.join(', ')}.`,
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
      if (s.page != null) bySource.get(key).page = s.page
    }
  }
  return [...bySource.values()]
}

export function createAssistantService({ ai, vectors, logger }) {
  const pending = new Set()
  const chains = new Map()
  const indexed = new Set()

  // Strictly exclude soft-deleted documents from both answers and vector indexing.
  const loadDocs = async (patientId) =>
    readable(await MedicalDocument.find({ patientId, deletedAt: null }))

  // ---- indexing (pgvector with SHA-1 embedding cache) ---------------------------------------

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
    if (indexed.size >= 512) indexed.delete(indexed.values().next().value)
    indexed.add(patientId)
  }

  function scheduleReindex(patientId) {
    const run = (chains.get(patientId) ?? Promise.resolve())
      .then(() => reindexNow(patientId))
      .catch(() => logger?.warn('search index update failed'))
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
    const tEmbed = Date.now()
    try {
      const [embedding] = await ai.embed([query], 'RETRIEVAL_QUERY')
      const embedMs = Date.now() - tEmbed
      const tSearch = Date.now()
      let hits = await vectors.search(patientId, embedding, TOP_K)
      if (hits.length === 0 && !indexed.has(patientId)) {
        await (chains.get(patientId) ?? scheduleReindex(patientId))
        if (indexed.has(patientId)) hits = await vectors.search(patientId, embedding, TOP_K)
      }
      const searchMs = Date.now() - tSearch
      return {
        passages: hits.filter((h) => h.similarity >= MIN_SIMILARITY),
        embedMs,
        searchMs,
      }
    } catch {
      logger?.warn('vector retrieval skipped')
      return { passages: [], embedMs: Date.now() - tEmbed, searchMs: 0 }
    }
  }

  const unavailableError = () =>
    new AppError(
      503,
      'The AI assistant is temporarily unavailable. Please try again in a moment.',
      'AI_UNAVAILABLE',
    )

  async function ask(patientId, question, { history: rawHistory = [], language: reqLang } = {}) {
    const totalStart = Date.now()
    const user = ALLOWED_LANGS.has(reqLang)
      ? null
      : await User.findById(patientId).select('preferences')
    const savedLanguage = user?.preferences?.preferredLanguage
    const preferredLanguage = ALLOWED_LANGS.has(reqLang)
      ? reqLang
      : ALLOWED_LANGS.has(savedLanguage)
        ? savedLanguage
        : 'en'
    let intent
    try {
      intent = intentSchema.parse(
        await ai.understand({
          system: INTENT_SYSTEM,
          prompt: JSON.stringify({
            question,
            preferredLanguage,
            history: normaliseHistory(rawHistory)
              .filter((turn) => turn.role === 'user')
              .map((turn) => turn.text),
          }),
        }),
      )
    } catch {
      logger?.warn('assistant intent classification unavailable')
      throw unavailableError()
    }
    const { language } = intent
    if (['unrelated', 'ambiguous', 'urgent'].includes(intent.kind))
      return scopeResponse(intent.kind, language)
    if (!intent.medicalQuestion) return scopeResponse('ambiguous', language)
    const medicalQuestion = intent.medicalQuestion
    const application = intent.kind === 'application'
    const withoutRecords = application || intent.kind === 'general' || intent.scope === 'general'
    const plan = planRetrieval(medicalQuestion)
    plan.kind = application
      ? 'application'
      : withoutRecords
        ? 'general_education'
        : intent.scope === 'mixed'
          ? 'mixed'
          : 'patient_records'
    plan.language = language
    const dbStart = Date.now()
    const emptyVector = { passages: [], embedMs: 0, searchMs: 0 }
    const [docs, profile, conflicts, processing, vectorResult] = withoutRecords
      ? [[], null, [], false, emptyVector]
      : await Promise.all([
          loadDocs(patientId),
          PatientProfile.findOne({ patientId }),
          Conflict.find({ patientId }),
          MedicalDocument.exists({ patientId, status: 'processing', deletedAt: null }),
          plan.needsVectorSearch
            ? retrievePassages(medicalQuestion, patientId)
            : Promise.resolve(emptyVector),
        ])
    const dbMs = Date.now() - dbStart
    const hasProcessing = Boolean(processing)
    const catalog = buildRecordCatalog({ docs, profile, conflicts, hasProcessing })
    const documentsById = new Map(docs.map((doc) => [doc._id, doc]))
    const currentChunks = new Map()
    const activePassages = vectorResult.passages.flatMap((hit) => {
      const doc = documentsById.get(hit.documentId)
      if (!doc) return []
      if (!currentChunks.has(doc._id)) currentChunks.set(doc._id, chunkDocument(doc).chunks)
      const chunk = currentChunks
        .get(doc._id)
        .find((entry) => entry.id === hit.id && entry.content === hit.content)
      return chunk ? [{ ...chunk, documentId: doc._id }] : []
    })

    const sources = withoutRecords
      ? []
      : buildEvidence({ plan, docs, profile, conflicts, hasProcessing, passages: activePassages })

    const basePrompt = buildAnswerPrompt({
      question: medicalQuestion,
      plan,
      sources,
      catalog,
      history: [],
      language: plan.language,
      hasProcessing,
    })

    const llmStart = Date.now()
    let verdict = null
    let usedAttempt = 0
    let hint = ''
    for (let attempt = 0; attempt < 2; attempt++) {
      let rawAnswer
      try {
        rawAnswer = await ai.answer({
          system: ANSWER_SYSTEM_PROMPT,
          prompt: `${basePrompt}${hint}`,
        })
      } catch {
        logger?.warn('answer generation failed')
        throw unavailableError()
      }
      const check = validateAnswer({ raw: rawAnswer, sources, plan })
      if (check.ok) {
        verdict = check
        usedAttempt = attempt
        break
      }
      hint = `\n\nCORRECTION NEEDED: ${check.reason}`
    }
    const llmMs = Date.now() - llmStart
    const totalMs = Date.now() - totalStart

    if (!verdict) {
      logger?.warn({ llmMs, totalMs }, 'answer validation failed after retry')
      throw unavailableError()
    }

    // Safe performance telemetry — no medical content, no prompts, no API keys.
    logger?.info(
      {
        assistantTiming: {
          dbMs,
          embedMs: vectorResult.embedMs,
          vectorSearchMs: vectorResult.searchMs,
          llmMs,
          totalMs,
          sourcesCount: sources.length,
          passagesCount: activePassages.length,
        },
      },
      'assistant response completed',
    )

    const citations = buildCitations(sources, verdict.citedSourceIds)
    const usedSources = sources.filter((s) => verdict.citedSourceIds.includes(s.id))
    const uncertain = usedSources.some((s) => s.verification === 'conflict')
      ? 'conflict'
      : usedSources.some((s) => s.verification === 'ai_extracted' || s.verification === 'mixed')
        ? 'unconfirmed'
        : null

    const responseType =
      application && verdict.answerType === 'general'
        ? 'application'
        : verdict.answerType === 'general'
          ? 'general'
          : verdict.answerType === 'mixed'
            ? 'mixed'
            : verdict.answerType === 'clarification'
              ? 'clarification'
              : !verdict.found
                ? 'notFound'
                : 'text'

    const evidenceScore = computeAssistantScore({
      responseType,
      usedSources,
      attempt: usedAttempt,
      uncertaintyNote: verdict.uncertaintyNote,
    })

    return {
      type: responseType,
      language: plan.language,
      data: {
        answer: verdict.answer,
        outsideScope: intent.hasUnrelatedPart,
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
      evidenceScore,
      suggestions: verdict.followUps,
      topic: { type: responseType },
      timing: {
        totalMs,
        retrievalMs: dbMs + vectorResult.embedMs + vectorResult.searchMs,
        llmMs,
      },
    }
  }

  // ---- document explainer (structured read for the Explain tab) -----------------------------

  async function explainDocument(patientId, documentId) {
    const doc = await MedicalDocument.findOne({ _id: documentId, patientId, deletedAt: null })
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
