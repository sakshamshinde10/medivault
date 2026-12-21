const VERIFICATION_WEIGHT = {
  patient_confirmed: 1,
  patient_edited: 1,
  patient_reported: 0.85,
  mixed: 0.65,
  ai_extracted: 0.5,
  conflict: 0.25,
}

const SKIPPED_TYPES = new Set(['general', 'clarification', 'notFound', 'urgent'])

/**
 * Computes a deterministic 0–100 "Record support" score for patient-assistant answers.
 * Never comes from the LLM's self-reported probability: uses only verification state,
 * citation/numeric grounding, extraction OCR confidence, and vector similarity.
 */
export function computeAssistantScore({
  responseType,
  usedSources = [],
  attempt = 0,
  uncertaintyNote = null,
}) {
  if (SKIPPED_TYPES.has(responseType)) return null
  if (!Array.isArray(usedSources) || usedSources.length === 0) {
    return {
      value: 0,
      level: 'low',
      factors: ['noSources'],
      breakdown: { verification: 0, grounding: 0, ocr: 0, retrieval: 0 },
    }
  }

  const factors = []

  // 1. Source verification state (40 pts)
  const avgVerification =
    usedSources.reduce((sum, s) => sum + (VERIFICATION_WEIGHT[s.verification] ?? 0.5), 0) /
    usedSources.length
  const verification = Math.round(avgVerification * 40)
  if (usedSources.some((s) => s.verification === 'ai_extracted' || s.verification === 'mixed')) {
    factors.push('unconfirmed')
  }

  // 2. Citation & numeric grounding (30 pts)
  const grounding = 20 + (attempt === 0 ? 10 : 5)
  if (attempt > 0) factors.push('validationRetry')

  // 3. Extraction / OCR reading confidence (20 pts)
  const confidences = usedSources
    .map((s) => s.confidence)
    .filter((c) => typeof c === 'number' && Number.isFinite(c))
  const minConfidence =
    confidences.length > 0 ? Math.max(0, Math.min(1, Math.min(...confidences))) : 0.85
  const ocr = Math.round(minConfidence * 20)
  const hasLowConfidence = confidences.length > 0 && minConfidence < 0.7
  if (hasLowConfidence) factors.push('lowScanConfidence')

  // 4. Retrieval relevance (10 pts; neutral 8 when answered purely from structured DB lookups)
  const similarities = usedSources
    .map((s) => s.similarity)
    .filter((x) => typeof x === 'number' && Number.isFinite(x))
  const retrieval =
    similarities.length > 0
      ? Math.round(Math.min(1, Math.max(0, Math.max(...similarities)) / 0.75) * 10)
      : 8

  let value = verification + grounding + ocr + retrieval

  // Safety caps
  if (usedSources.some((s) => s.verification === 'conflict')) {
    value = Math.min(value, 55)
    factors.push('conflict')
  }
  if (hasLowConfidence) {
    value = Math.min(value, 69)
  }
  if (uncertaintyNote) {
    value = Math.min(value, 79)
    factors.push('uncertaintyNote')
  }

  value = Math.max(0, Math.min(100, value))
  const level = value >= 80 ? 'high' : value >= 55 ? 'medium' : 'low'

  return {
    value,
    level,
    factors,
    breakdown: { verification, grounding, ocr, retrieval },
  }
}
