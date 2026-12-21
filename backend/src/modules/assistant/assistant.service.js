import { unknownNumbers } from '../../ai/explain/explain.js'
import { chunkDocument } from '../../ai/retrieval/chunker.js'
import { AppError, notFound } from '../../lib/errors.js'
import { User } from '../auth/user.model.js'
import { MedicalDocument } from '../documents/document.model.js'
import { Conflict } from '../health/conflict.model.js'
import { labReference, parseRange, positionOf, readable } from '../health/derive.js'
import { PatientProfile } from '../profile/profile.model.js'
import { buildEvidence, buildRecordCatalog } from './evidence.js'
import { ANSWER_SYSTEM_PROMPT, buildAnswerPrompt } from './prompt.js'
import { computeAssistantScore } from './scoring.js'

const TOP_K = 4
const MIN_SIMILARITY = 0.35
const ALLOWED_LANGS = new Set(['en', 'hi', 'mr'])

// Lightweight retrieval-scope hints (ONLY chooses which DB slices / vector search to load —
// NEVER generates answers or templates; Gemini always produces every response dynamically).
const URGENT_HINT =
  /chest pain|can.?t breathe|cannot breathe|difficulty breathing|short(ness)? of breath|unconscious|severe bleeding|heart attack|stroke|seizure|suicid|overdose|सीने में दर्द|सांस (लेने|नहीं)|छातीत दुखत|श्वास घेता/i
const GENERAL_HINT =
  /^(what is|what are|what causes|why does|why do|how do|how can|how to|is it normal|can i|should i|symptoms of|treatment for|cure for|क्या है|कैसे|क्यों|म्हणजे काय|कसे|का होते)/i
const PERSONAL_HINT =
  /\b(my|mine|me|i|latest|previous|earlier|last|compare|report|result|reading|prescri|uploaded|record|document)\b|मेरा|मेरी|मेरे|माझ|मला|मी|रिपोर्ट|अहवाल/i
const HI_SCRIPT = /[\u0900-\u097F]/
const MR_WORDS = /आहे|माझ|तुमच|अहवाल|कागदपत्र|औषध|कसे|काही/

function detectLanguage(question, preferredLanguage) {
  if (HI_SCRIPT.test(question)) return MR_WORDS.test(question) ? 'mr' : preferredLanguage === 'mr' ? 'mr' : 'hi'
  return preferredLanguage
}

function planRetrieval(question, history, preferredLanguage) {
  const q = String(question ?? '')
  const language = detectLanguage(q, preferredLanguage)
  const urgentWarning = URGENT_HINT.test(q)
  const isGeneral = GENERAL_HINT.test(q.trim()) && !PERSONAL_HINT.test(q)
  if (isGeneral) {
    return {
      kind: 'general_education',
      language,
      domains: [],
      labKeys: [],
      medicationTerms: [],
      compareHistory: false,
      needsVectorSearch: false,
      searchQuery: '',
      urgentWarning,
    }
  }

  const allText = `${q} ${history.slice(-2).map((h) => h.text).join(' ')}`.toLowerCase()
  const domains = new Set()
  const labKeys = []

  if (/blood\s*group|blood\s*type|ब्लड ग्रुप|रक्त ?गट|रक्त ?समूह/.test(allText)) domains.add('bloodGroup')
  if (/allerg|एलर्जी|ॲलर्जी|अलर्जी|ऍलर्जी/.test(allText)) domains.add('allergies')
  if (/hb|ha?emoglobin|wbc|white blood|platelet|blood\s*report|cbc|lab|test|हीमोग्लोबिन|हिमोग्लोबिन|प्लेटलेट/.test(allText)) {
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
  if (/diagnos|condition|diabet|sugar|anaemi|anemi|निदान|आजार|बीमारी/.test(allText)) domains.add('conditions')
  if (/hospital|admit|discharge|surgery|visit|अस्पताल|डिस्चार्ज|रुग्णालय/.test(allText)) {
    domains.add('hospitalVisits')
  }
  if (/how many|uploaded|documents?|files?|records?|pending|confirm|missing|incomplete|gap/.test(allText)) {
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

  const compareHistory = /compar|previous|earlier|before|trend|better|worse|change|पिछ|तुलना|पूर्वी|आधी/.test(allText)
  // Skip expensive embedding calls only for pure blood-group / allergies lookups.
  const profileOnly =
    domains.size > 0 &&
    [...domains].every((d) => d === 'bloodGroup' || d === 'allergies' || d === 'profile')

  return {
    kind: 'patient_records',
    language,
    domains: [...domains],
    labKeys,
    medicationTerms: [],
    compareHistory,
    needsVectorSearch: !profileOnly,
    searchQuery: q.slice(0, 240),
    urgentWarning,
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

  const answerType = ['records', 'general', 'mixed', 'clarification', 'not_found'].includes(
    raw?.answerType,
  )
    ? raw.answerType
    : raw?.found === false
      ? 'not_found'
      : plan.kind === 'general_education'
        ? 'general'
        : 'records'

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
  const chains = new Map()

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
  }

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
    const tEmbed = Date.now()
    try {
      const [embedding] = await ai.embed([query], 'RETRIEVAL_QUERY')
      const embedMs = Date.now() - tEmbed
      const tSearch = Date.now()
      const hits = await vectors.search(patientId, embedding, TOP_K)
      const searchMs = Date.now() - tSearch
      return {
        passages: hits.filter((h) => h.similarity >= MIN_SIMILARITY),
        embedMs,
        searchMs,
      }
    } catch (err) {
      logger?.warn({ err: err.message }, 'vector retrieval skipped')
      return { passages: [], embedMs: Date.now() - tEmbed, searchMs: 0 }
    }
  }

  const unavailableError = () =>
    new AppError(
      503,
      'The AI assistant is temporarily unavailable. Please try again in a moment.',
      'AI_UNAVAILABLE',
    )

  // ---- fast single-pass dynamic Gemini assistant pipeline -----------------------------------

  async function ask(patientId, question, { history: rawHistory = [], language: reqLang } = {}) {
    const totalStart = Date.now()
    const history = normaliseHistory(rawHistory)
    const fallbackLang = ALLOWED_LANGS.has(reqLang) ? reqLang : 'en'
    const plan = planRetrieval(question, history, fallbackLang)

    // Run independent DB loads AND conditional pgvector search in parallel!
    const dbStart = Date.now()
    const [docs, profile, userRow, conflicts, processing, vectorResult] = await Promise.all([
      loadDocs(patientId),
      PatientProfile.findOne({ patientId }),
      User.findById(patientId).select('preferences'),
      Conflict.find({ patientId }),
      MedicalDocument.exists({ patientId, status: 'processing', deletedAt: null }),
      plan.needsVectorSearch
        ? retrievePassages(plan.searchQuery, patientId)
        : Promise.resolve({ passages: [], embedMs: 0, searchMs: 0 }),
    ])
    const dbMs = Date.now() - dbStart

    const savedLang = profile?.preferredLanguage ?? userRow?.preferences?.preferredLanguage
    const preferredLanguage = ALLOWED_LANGS.has(reqLang)
      ? reqLang
      : ALLOWED_LANGS.has(savedLang)
        ? savedLang
        : 'en'
    plan.language = detectLanguage(question, preferredLanguage)

    const hasProcessing = Boolean(processing)
    const catalog = buildRecordCatalog({ docs, profile, conflicts, hasProcessing })
    const activePassages =
      docs.length > 0
        ? vectorResult.passages.filter((p) => docs.some((d) => d._id === p.documentId))
        : []

    const sources =
      plan.kind === 'general_education'
        ? []
        : buildEvidence({ plan, docs, profile, conflicts, hasProcessing, passages: activePassages })

    const basePrompt = buildAnswerPrompt({
      question,
      plan,
      sources,
      catalog,
      history,
      language: plan.language,
      hasProcessing,
    })

    // Single dynamic Gemini call (saves an entire round-trip compared to sequential understand -> answer).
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
      } catch (err) {
        logger?.warn({ err: err.message, code: err.code }, 'answer generation failed')
        throw unavailableError()
      }
      const check = validateAnswer({ raw: rawAnswer, sources, plan, question, history })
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
