import { describe, expect, it } from 'vitest'
import { computeAssistantScore } from '../src/modules/assistant/scoring.js'
import { computeReviewScore } from '../src/modules/doctor/clinicalAi.js'

describe('computeAssistantScore', () => {
  it('returns null for non-record answer types', () => {
    for (const responseType of ['general', 'clarification', 'notFound', 'urgent']) {
      expect(computeAssistantScore({ responseType, usedSources: [] })).toBeNull()
    }
  })

  it('scores confirmed high-confidence structured answers as high', () => {
    const score = computeAssistantScore({
      responseType: 'text',
      attempt: 0,
      usedSources: [{ verification: 'patient_confirmed', confidence: 0.96 }],
    })
    expect(score.level).toBe('high')
    expect(score.value).toBeGreaterThanOrEqual(80)
    expect(score.breakdown).toEqual({ verification: 40, grounding: 30, ocr: 19, retrieval: 8 })
    expect(score.factors).toEqual([])
  })

  it('reduces grounding points when validation required a retry', () => {
    const first = computeAssistantScore({
      responseType: 'text',
      attempt: 0,
      usedSources: [{ verification: 'patient_confirmed', confidence: 0.95 }],
    })
    const retried = computeAssistantScore({
      responseType: 'text',
      attempt: 1,
      usedSources: [{ verification: 'patient_confirmed', confidence: 0.95 }],
    })
    expect(retried.breakdown.grounding).toBe(first.breakdown.grounding - 5)
    expect(retried.factors).toContain('validationRetry')
  })

  it('caps score at 69 when cited OCR confidence is low (< 0.7)', () => {
    const score = computeAssistantScore({
      responseType: 'text',
      usedSources: [{ verification: 'patient_confirmed', confidence: 0.55 }],
    })
    expect(score.value).toBeLessThanOrEqual(69)
    expect(score.factors).toContain('lowScanConfidence')
  })

  it('caps score at 55 when sources conflict', () => {
    const score = computeAssistantScore({
      responseType: 'text',
      usedSources: [
        { verification: 'conflict', confidence: 0.95 },
        { verification: 'patient_confirmed', confidence: 0.95 },
      ],
    })
    expect(score.value).toBeLessThanOrEqual(55)
    expect(score.factors).toContain('conflict')
  })

  it('uses vector similarity for retrieval points when present', () => {
    const score = computeAssistantScore({
      responseType: 'text',
      usedSources: [{ verification: 'patient_confirmed', similarity: 0.75 }],
    })
    expect(score.breakdown.retrieval).toBe(10)
  })
})

describe('computeReviewScore', () => {
  it('scores a fully backed agreeing medicine review as high', () => {
    const score = computeReviewScore({
      enriched: { verified: true, evidence: [{ kind: 'ingredient', source: 'RxNorm' }] },
      diagnosis: 'Fever',
      patient: { age: 40, gender: 'female', allergies: ['none'], medications: ['Paracetamol'] },
      aiEnhanced: true,
      aiUnavailable: false,
      modelVerdict: 'potentially_appropriate',
      fallbackVerdict: 'potentially_appropriate',
    })
    expect(score.value).toBe(100)
    expect(score.level).toBe('high')
    expect(score.factors).toEqual([])
  })

  it('caps coverage score when AI is unavailable or medicine is unknown', () => {
    const noAi = computeReviewScore({
      enriched: { verified: true, evidence: [{ kind: 'ingredient' }] },
      diagnosis: 'Fever',
      patient: { age: 40, gender: 'female', allergies: ['none'], medications: ['x'] },
      aiEnhanced: false,
      aiUnavailable: true,
      fallbackVerdict: 'potentially_appropriate',
    })
    expect(noAi.value).toBeLessThanOrEqual(65)
    expect(noAi.factors).toContain('Reference check only (AI unavailable)')

    const unknown = computeReviewScore({
      enriched: { verified: false, evidence: [] },
      diagnosis: 'Fever',
      patient: { age: 40, gender: 'female', allergies: ['none'], medications: ['x'] },
      aiEnhanced: true,
      aiUnavailable: false,
      modelVerdict: 'review_required',
      fallbackVerdict: 'review_required',
    })
    expect(unknown.value).toBeLessThanOrEqual(69)
    expect(unknown.factors).toContain('Medicine not matched in built-in catalogue')
  })

  it('penalizes disagreement between AI and deterministic checks', () => {
    const score = computeReviewScore({
      enriched: { verified: true, evidence: [] },
      diagnosis: 'Fever',
      patient: { age: 40, gender: 'female', allergies: ['none'], medications: ['x'] },
      aiEnhanced: true,
      aiUnavailable: false,
      modelVerdict: 'review_required',
      fallbackVerdict: 'potentially_appropriate',
    })
    expect(score.breakdown.agreement).toBe(10)
    expect(score.factors).toContain('AI assessment differed from deterministic reference check')
  })
})
