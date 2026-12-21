import { ProcessingError } from '../../lib/processingError.js'
import {
  ALLOWED_KEYS,
  DATE_KEYS,
  DEFAULT_TITLE,
  DOCUMENT_TYPES,
  LAYOUT,
  MAX_MEDICINES,
  MED_FIELDS,
  NUMERIC_KEYS,
} from './catalog.js'
import { safeSourceText } from './sourceSafety.js'
import { parseLooseDate, plausibleDate } from './dates.js'

const clean = (v, max) => {
  if (v == null) return null
  const s = String(v).replace(/\s+/g, ' ').trim().slice(0, max)
  return s || null
}
const clamp01 = (n) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0)
const squash = (s) => s.toLowerCase().replace(/[\s.,:;()_/\\-]/g, '')

/**
 * Checks a value against the line it was read from. A value the source text does not contain is
 * the signature of a hallucination: relocate it if it appears elsewhere, otherwise distrust it.
 */
function ground(field, lines, warnings) {
  if (field.value == null) return { ...field, line: -1, confidence: 0 }
  const needle = squash(field.value)
  const holds = (i) => i >= 0 && i < lines.length && squash(lines[i]).includes(needle)
  if (needle && holds(field.line)) return field
  const found = needle ? lines.findIndex((_, i) => holds(i)) : -1
  if (found >= 0) return { ...field, line: found }
  warnings.push(`NOT_IN_SOURCE:${field.key}`)
  return { ...field, value: null, unit: null, reference: null, line: -1, confidence: 0 }
}

function tidyValue(key, value, unit) {
  if (value == null || !NUMERIC_KEYS.includes(key)) return { value, unit }
  const m = /^([<>]?\s*\d+(?:[.,]\d+)?)\s*(.*)$/.exec(value)
  if (!m) return { value, unit }
  return { value: m[1].replace(/\s+/g, '').replace(',', '.'), unit: unit ?? clean(m[2], 40) }
}

/** Turns validated model output into the stored document shape. Throws ProcessingError. */
export function normaliseExtraction(raw, { uploadedAt = new Date() } = {}) {
  if (raw.relevance === 'unreadable') throw new ProcessingError('UNREADABLE')
  if (raw.relevance === 'non_medical') throw new ProcessingError('NOT_MEDICAL')
  if (raw.readable === false) throw new ProcessingError('UNREADABLE')
  if (raw.relevance === 'uncertain' || raw.classificationConfidence < 0.65) {
    throw new ProcessingError('UNCERTAIN_DOCUMENT')
  }
  if (!raw.isMedicalDocument || !DOCUMENT_TYPES.includes(raw.documentType)) {
    throw new ProcessingError('NOT_MEDICAL')
  }
  const type = raw.documentType
  const lines = raw.sourceLines.map(safeSourceText)
  const readableLines = lines.filter((line) => line.trim()).length
  const manualReview = Boolean(raw.manualReview || raw.relevance === 'partial')
  // Raw X-rays/MRI/CT/ultrasound images often contain zero printed text lines.
  if (type !== 'imaging' && (readableLines === 0 || (readableLines < 2 && !manualReview))) {
    throw new ProcessingError('UNREADABLE')
  }

  const warnings = raw.warnings.filter((w) => /^[A-Z_]{2,60}$/.test(w))
  if (manualReview) warnings.push('MEDICAL_REVIEW_REQUIRED')
  if (type === 'imaging' && !warnings.includes('RADIOLOGY_REVIEW_REQUIRED')) {
    warnings.push('RADIOLOGY_REVIEW_REQUIRED')
  }
  const allowed = ALLOWED_KEYS[type]

  const parsed = raw.fields
    .filter((f) => allowed.has(f.key))
    .map((f) => {
      const value = clean(safeSourceText(f.value), 300)
      const t = tidyValue(f.key, value, clean(safeSourceText(f.unit), 40))
      return ground(
        {
          key: f.key,
          value: t.value,
          unit: t.unit,
          reference: clean(safeSourceText(f.reference), 60),
          confidence: value == null ? 0 : clamp01(f.confidence),
          line: Number.isInteger(f.line) ? f.line : -1,
        },
        lines,
        warnings,
      )
    })

  // Singles keep the first reading of a key. Medicines are grouped as they appear.
  const medKeys = MED_FIELDS[type] ?? []
  const singles = new Map()
  const medicines = []
  for (const f of parsed) {
    if (medKeys.includes(f.key)) {
      if (f.key === 'medication' || medicines.length === 0) medicines.push({})
      const current = medicines[medicines.length - 1]
      if (!current[f.key]) current[f.key] = f
    } else if (!singles.has(f.key)) {
      singles.set(f.key, f)
    }
  }
  if (medKeys.length && medicines.length === 0) medicines.push({})

  const empty = (key) => ({
    key,
    value: null,
    unit: null,
    reference: null,
    confidence: 0,
    line: -1,
  })
  const ordered = []
  for (const slot of LAYOUT[type]) {
    if (slot === '@meds') {
      for (const med of medicines.slice(0, MAX_MEDICINES)) {
        for (const key of medKeys) ordered.push(med[key] ?? empty(key))
      }
    } else {
      ordered.push(singles.get(slot) ?? empty(slot))
    }
  }

  const fields = ordered.map((f, i) => ({
    id: `f${i + 1}`,
    ...f,
    original: f.value,
    state: 'extracted',
  }))

  // The document date drives the timeline, so it must be real. Else fall back to the upload day.
  const fromField = fields.find((f) => DATE_KEYS.includes(f.key) && f.value)
  const candidates = [raw.documentDate, fromField?.value]
  const found = candidates.map(parseLooseDate).find((d) => plausibleDate(d, uploadedAt))
  if (!found) warnings.push('DATE_FROM_UPLOAD')

  const safeLines =
    lines.length > 0
      ? lines
      : type === 'imaging'
        ? [clean(safeSourceText(raw.title), 120) ?? DEFAULT_TITLE.imaging]
        : lines

  return {
    type,
    title: clean(safeSourceText(raw.title), 120) ?? DEFAULT_TITLE[type],
    facility: clean(safeSourceText(raw.facility), 160),
    date: found ?? uploadedAt.toISOString().slice(0, 10),
    language: clean(raw.language, 20),
    sourceText: safeLines,
    sourcePages: raw.sourcePages?.length === lines.length ? raw.sourcePages : [],
    medicalRelevance: raw.relevance ?? 'medical',
    medicalReviewRequired: manualReview,
    fields,
    warnings: [...new Set(warnings)].slice(0, 20),
  }
}
