import { enrichReview, reviewMedicine as reviewAgainstCatalogue } from '../medicines/review.js'

const SMART_REVIEW_SYSTEM = `You are a clinical decision-support assistant helping a licensed doctor review a draft prescription.
You do NOT prescribe medicines and you are NOT the decision-maker.

RULES:
- Review the selected medicine strictly against the diagnosis, dose/route/frequency/duration, patient age/gender, allergies, existing medicines, and deterministic reference findings supplied below.
- Never invent drug interactions, contraindications, doses, or patient facts not present in the input or well-established pharmacology.
- Clearly distinguish verified reference findings from unverified considerations or missing patient data.
- Never claim 100% accuracy or guarantee safety.
- Classify verdict as one of:
  - "potentially_appropriate": consistent with diagnosis and available info (NOT a guarantee of safety)
  - "review_required": missing information, dosing details to confirm, or unverified match
  - "potential_safety_concern": possible allergy conflict, interaction, contraindication, or duplicate therapy
- Suggest 0 to 3 alternatives ONLY when genuinely appropriate for the entered diagnosis, including active ingredient, reason, and safety considerations. Never instruct auto-replacement.

Reply with JSON only:
{
  "verdict": "potentially_appropriate" | "review_required" | "potential_safety_concern",
  "summary": "Short plain clinician-facing explanation (2-3 sentences).",
  "checked": ["..."],
  "concerns": ["..."],
  "missingInformation": ["..."],
  "nextSteps": ["..."],
  "alternatives": [
    {
      "activeIngredient": "...",
      "reason": "...",
      "safetyConsiderations": "...",
      "verified": false
    }
  ]
}`

const LAB_SUGGEST_SYSTEM = `You are a clinical decision-support assistant helping a licensed doctor consider relevant laboratory investigations during a consultation.
You NEVER automatically order tests. Every suggestion requires explicit doctor approval.

RULES:
- Suggest 0 to 6 relevant laboratory tests strictly grounded in the documented diagnosis, chief complaint, symptoms, or assessment.
- If the clinical context is too vague or missing, return an empty array and say why in "note".
- Clearly explain why each test may be relevant.
- Do not invent patient values or claim certainty.

Reply with JSON only:
{
  "note": "Brief context or missing information note",
  "suggestions": [
    {
      "testName": "Complete Blood Count (CBC)",
      "category": "Hematology",
      "reason": "Why this test may be relevant",
      "clinicalIndication": "Short indication",
      "fastingRequired": false,
      "priority": "routine" | "urgent"
    }
  ]
}`

/**
 * Deterministic 0–100 "Evidence coverage" score for a medicine review.
 * Measures how well-backed the check is (catalogue match, patient context completeness,
 * external references, AI agreement) — strictly separate from the clinical safety verdict.
 */
export function computeReviewScore({
  enriched,
  diagnosis,
  patient = {},
  aiEnhanced = false,
  aiUnavailable = false,
  modelVerdict = null,
  fallbackVerdict = null,
}) {
  const factors = []

  // 1. Catalogue verification (35 pts)
  const catalogue = enriched?.verified ? 35 : 10
  if (!enriched?.verified) factors.push('Medicine not matched in built-in catalogue')

  // 2. External public reference evidence (15 pts; neutral 10 if no external hits)
  const hasExternal = Array.isArray(enriched?.evidence) && enriched.evidence.length > 0
  const external = hasExternal ? 15 : 5
  if (!hasExternal) factors.push('No external RxNorm/openFDA label evidence attached')

  // 3. Patient context completeness (30 pts: 6 pts each)
  const checks = [
    [Boolean(String(diagnosis ?? '').trim()), 'diagnosis'],
    [patient.age != null, 'age'],
    [Boolean(patient.gender), 'gender'],
    [Array.isArray(patient.allergies) && patient.allergies.length > 0, 'allergy history'],
    [Array.isArray(patient.medications) && patient.medications.length > 0, 'current medicines'],
  ]
  const missingCtx = checks.filter(([ok]) => !ok).map(([, label]) => label)
  const context = (checks.length - missingCtx.length) * 6
  if (missingCtx.length > 0) {
    factors.push(`Missing context: ${missingCtx.join(', ')}`)
  }

  // 4. AI + deterministic check agreement (20 pts)
  let agreement = 0
  if (aiUnavailable || !aiEnhanced) {
    agreement = 0
    factors.push('Reference check only (AI unavailable)')
  } else if (modelVerdict === fallbackVerdict) {
    agreement = 20
  } else {
    agreement = 10
    factors.push('AI assessment differed from deterministic reference check')
  }

  let value = catalogue + external + context + agreement
  if (aiUnavailable || !aiEnhanced) value = Math.min(value, 65)
  if (!enriched?.verified) value = Math.min(value, 69)
  value = Math.max(0, Math.min(100, value))

  const level = value >= 80 ? 'high' : value >= 55 ? 'medium' : 'low'
  return {
    value,
    level,
    factors,
    breakdown: { catalogue, external, context, agreement },
  }
}

/**
 * Runs deterministic catalogue + optional RxNorm/openFDA review first, then optionally enriches
 * with a structured Gemini clinical decision-support summary.
 */
export async function runSmartMedicineReview({
  ai,
  external,
  medicine,
  medicineDetails = {},
  diagnosis,
  others = [],
  patient,
}) {
  const base = reviewAgainstCatalogue({ medicine, diagnosis, others, patient })
  const enriched = await enrichReview(base, {
    external,
    others: [...others, ...patient.medications],
  })

  const fallbackVerdict =
    enriched.status === 'concern'
      ? 'potential_safety_concern'
      : enriched.status === 'noIssue'
        ? 'potentially_appropriate'
        : 'review_required'

  if (!ai?.answer) {
    const evidenceScore = computeReviewScore({
      enriched,
      diagnosis,
      patient,
      aiEnhanced: false,
      aiUnavailable: true,
      fallbackVerdict,
    })
    return {
      ...enriched,
      verdict: fallbackVerdict,
      aiEnhanced: false,
      aiUnavailable: true,
      aiSummary: null,
      checked: [],
      nextSteps: [],
      aiAlternatives: [],
      evidenceScore,
    }
  }

  try {
    const prompt = JSON.stringify({
      medicine: {
        name: medicine,
        ...medicineDetails,
      },
      diagnosis: diagnosis || null,
      otherSelectedMedicines: others,
      patientContext: {
        age: patient.age,
        gender: patient.gender,
        allergies: patient.allergies,
        conditions: patient.conditions,
        existingMedications: patient.medications,
      },
      deterministicFindings: {
        matchedGeneric: enriched.matched ?? null,
        verifiedInCatalogue: enriched.verified,
        allergyHits: enriched.allergy,
        interactions: enriched.interactions,
        contraindications: enriched.contraindications,
        duplicates: enriched.duplicates,
        missingInfo: enriched.missing,
        externalEvidence: enriched.evidence,
      },
    })
    const raw = await ai.answer({ system: SMART_REVIEW_SYSTEM, prompt })
    const allowed = ['potentially_appropriate', 'review_required', 'potential_safety_concern']
    // Never let the LLM downgrade a deterministic safety concern.
    const modelVerdict = allowed.includes(raw?.verdict) ? raw.verdict : fallbackVerdict
    const verdict =
      fallbackVerdict === 'potential_safety_concern' ? 'potential_safety_concern' : modelVerdict

    const evidenceScore = computeReviewScore({
      enriched,
      diagnosis,
      patient,
      aiEnhanced: true,
      aiUnavailable: false,
      modelVerdict,
      fallbackVerdict,
    })

    return {
      ...enriched,
      verdict,
      aiEnhanced: true,
      aiUnavailable: false,
      aiSummary: typeof raw?.summary === 'string' ? raw.summary.trim().slice(0, 600) : null,
      checked: Array.isArray(raw?.checked)
        ? raw.checked.filter((x) => typeof x === 'string').slice(0, 8)
        : [],
      aiConcerns: Array.isArray(raw?.concerns)
        ? raw.concerns.filter((x) => typeof x === 'string').slice(0, 8)
        : [],
      missingInformation: Array.isArray(raw?.missingInformation)
        ? raw.missingInformation.filter((x) => typeof x === 'string').slice(0, 8)
        : enriched.missing,
      nextSteps: Array.isArray(raw?.nextSteps)
        ? raw.nextSteps.filter((x) => typeof x === 'string').slice(0, 6)
        : [],
      aiAlternatives: Array.isArray(raw?.alternatives)
        ? raw.alternatives
            .filter((a) => a && typeof a.activeIngredient === 'string')
            .slice(0, 3)
            .map((a) => ({
              activeIngredient: a.activeIngredient.trim().slice(0, 100),
              reason: String(a.reason ?? '').trim().slice(0, 300),
              safetyConsiderations: String(a.safetyConsiderations ?? '').trim().slice(0, 300),
              verified: false,
            }))
        : [],
      evidenceScore,
    }
  } catch {
    const evidenceScore = computeReviewScore({
      enriched,
      diagnosis,
      patient,
      aiEnhanced: false,
      aiUnavailable: true,
      fallbackVerdict,
    })
    return {
      ...enriched,
      verdict: fallbackVerdict,
      aiEnhanced: false,
      aiUnavailable: true,
      aiSummary: null,
      checked: [],
      nextSteps: [],
      aiAlternatives: [],
      evidenceScore,
    }
  }
}

/** Suggests relevant laboratory tests for doctor review. Never orders anything automatically. */
export async function suggestLaboratoryTests({
  ai,
  diagnosis,
  complaint,
  symptoms,
  assessment,
  patientAge,
  patientGender,
}) {
  const hasContext = [diagnosis, complaint, symptoms, assessment].some(
    (s) => typeof s === 'string' && s.trim().length >= 3,
  )
  if (!hasContext) {
    return {
      aiSuggested: true,
      note: 'Enter a diagnosis, chief complaint, or symptoms first so relevant tests can be considered.',
      suggestions: [],
    }
  }
  if (!ai?.answer) {
    return {
      aiSuggested: true,
      unavailable: true,
      note: 'AI test suggestions are temporarily unavailable. You can still add tests manually.',
      suggestions: [],
    }
  }
  const prompt = JSON.stringify({
    diagnosis: diagnosis || null,
    chiefComplaint: complaint || null,
    symptoms: symptoms || null,
    assessment: assessment || null,
    patientAge: patientAge ?? null,
    patientGender: patientGender ?? null,
  })
  const raw = await ai.answer({ system: LAB_SUGGEST_SYSTEM, prompt })
  const suggestions = Array.isArray(raw?.suggestions)
    ? raw.suggestions
        .filter((s) => s && typeof s.testName === 'string' && s.testName.trim())
        .slice(0, 6)
        .map((s) => ({
          testName: s.testName.trim().slice(0, 120),
          category: String(s.category ?? '').trim().slice(0, 60),
          reason: String(s.reason ?? '').trim().slice(0, 260),
          clinicalIndication: String(s.clinicalIndication ?? '').trim().slice(0, 200),
          fastingRequired: Boolean(s.fastingRequired),
          priority: s.priority === 'urgent' ? 'urgent' : 'routine',
          aiSuggested: true,
        }))
    : []
  return {
    aiSuggested: true,
    note: typeof raw?.note === 'string' ? raw.note.trim().slice(0, 300) : null,
    suggestions,
  }
}
