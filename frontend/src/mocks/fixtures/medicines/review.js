// Mirror of backend/src/modules/medicines/review.js. Keep the two in step.
import { CATALOGUE, CATALOGUE_SOURCE, INTERACTIONS } from './catalogue.js'

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
const includesAny = (text, keys) => keys.some((k) => text.includes(k))

/** Fast, deterministic search over generic, brand, ingredient and strength. No AI involved. */
export function searchMedicines(query, limit = 8) {
  const q = norm(query)
  if (q.length < 2) return []
  return CATALOGUE.map((m) => {
    const generic = norm(m.generic)
    const brands = m.brands.map(norm)
    let score = 0
    if (generic.startsWith(q) || brands.some((b) => b.startsWith(q))) score = 3
    else if (generic.includes(q) || brands.some((b) => b.includes(q))) score = 2
    else if (m.strengths.some((s) => norm(s).includes(q)) || m.forms.some((f) => f.includes(q)))
      score = 1
    return { m, score }
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.m.generic.localeCompare(b.m.generic))
    .slice(0, limit)
    .map(({ m }) => ({
      generic: m.generic,
      brands: m.brands,
      strengths: m.strengths,
      forms: m.forms,
      source: m.source,
    }))
}

export function findMedicine(name) {
  const n = norm(name)
  if (!n) return null
  return (
    CATALOGUE.find(
      (m) =>
        norm(m.generic) === n ||
        m.brands.some((b) => norm(b) === n) ||
        n.includes(norm(m.generic).split(' ')[0]) ||
        m.brands.some((b) => n.startsWith(norm(b))),
    ) ?? null
  )
}

const tagsOf = (m) => [norm(m.generic), m.group, ...(m.group.includes('nsaid') ? ['nsaid'] : [])]
const matches = (m, key) => tagsOf(m).includes(key) || norm(m.generic).startsWith(key)

/**
 * Structured medicine review. Everything here is a lookup against the catalogue and the patient's
 * recorded data. Absence of a finding is never reported as proof of safety, and anything that
 * cannot be checked is listed under `missing` or `unverified`.
 *
 * patient: { age, gender, allergies: string[], conditions: string[], medications: string[] }
 */
export function reviewMedicine({ medicine, diagnosis, others = [], patient }) {
  const found = findMedicine(medicine)
  const base = { medicine, references: [], allergy: [], interactions: [], contraindications: [] }
  if (!found) {
    return {
      ...base,
      status: 'review',
      categories: ['insufficient', 'verify'],
      verified: false,
      diagnosis: {
        state: 'unverified',
        text: 'This medicine is not in the available catalogue, so it cannot be verified.',
      },
      duplicates: [],
      missing: [],
      warnings: [],
      alternatives: [],
    }
  }

  const allergies = patient.allergies.map(norm)
  const conditionText = patient.conditions.map(norm).join(' | ')
  const diag = norm(diagnosis)

  const allergy = allergies
    .filter((a) => found.allergyKeys.some((k) => a.includes(k) || k.includes(a)))
    .map((a) => ({ allergy: a, note: `Recorded allergy "${a}" may apply to ${found.generic}.` }))

  const contraindications = found.avoidIf
    .filter((rule) => includesAny(conditionText, rule.keys))
    .map((rule) => ({ note: rule.note }))

  const current = [...patient.medications, ...others].map(findMedicine).filter(Boolean)
  const interactions = []
  for (const other of current) {
    if (other === found) continue
    for (const rule of INTERACTIONS) {
      const forward = matches(found, rule.a) && matches(other, rule.b)
      const reverse = matches(found, rule.b) && matches(other, rule.a)
      if (forward || reverse)
        interactions.push({ with: other.generic, severity: rule.severity, note: rule.note })
    }
  }
  const dedupe = (list, key) => [...new Map(list.map((x) => [key(x), x])).values()]
  const uniqueInteractions = dedupe(interactions, (x) => `${x.with}|${x.note}`)

  const duplicates = dedupe(
    current.filter(
      (o) => o === found || (o.group === found.group && o.group.length > 3 && o !== found),
    ),
    (o) => o.generic,
  ).map((o) => ({
    note:
      o === found
        ? `${found.generic} is already on the patient's medicine list.`
        : `${o.generic} is in the same group as ${found.generic}.`,
  }))

  const missing = []
  if (patient.allergies.length === 0)
    missing.push('No allergy information is recorded, so allergies could not be checked.')
  if (patient.conditions.length === 0)
    missing.push(
      'No existing conditions are recorded, so contraindications could not be fully checked.',
    )
  const needsKidney = found.avoidIf.some((r) => r.keys.includes('kidney'))
  if (needsKidney && !includesAny(conditionText, ['kidney', 'renal', 'ckd']))
    missing.push('Kidney function is not recorded; this medicine needs it considered.')
  if (
    found.avoidIf.some((r) => r.keys.includes('pregnan')) &&
    patient.gender === 'female' &&
    patient.age >= 12 &&
    patient.age <= 50
  )
    missing.push('Pregnancy status is not recorded; this medicine matters in pregnancy.')
  if (patient.age == null) missing.push('Age is not recorded.')
  else if (patient.age < 12)
    missing.push('Child patient: weight-based dosing must be checked by the doctor.')

  let diagnosisInfo
  if (!diag)
    diagnosisInfo = {
      state: 'unverified',
      text: 'No diagnosis entered, so relevance was not checked.',
    }
  else if (found.indications.some((i) => diag.includes(i) || i.includes(diag)))
    diagnosisInfo = {
      state: 'supported',
      text: `${found.generic} has a documented use that matches "${diagnosis}".`,
    }
  else
    diagnosisInfo = {
      state: 'notListed',
      text: `A use matching "${diagnosis}" is not listed for ${found.generic} in the available data. This may still be appropriate; the doctor decides.`,
    }

  const alternatives = diag
    ? CATALOGUE.filter(
        (m) =>
          m !== found &&
          m.indications.some((i) => diag.includes(i) || i.includes(diag)) &&
          !allergies.some((a) => m.allergyKeys.some((k) => a.includes(k))) &&
          !includesAny(
            conditionText,
            m.avoidIf.flatMap((r) => r.keys),
          ),
      )
        .slice(0, 3)
        .map((m) => ({
          generic: m.generic,
          indication: m.indications.find((i) => diag.includes(i) || i.includes(diag)),
          reason:
            'Has a documented use for this diagnosis and no recorded conflict with this patient’s allergies or conditions.',
          warnings: m.warnings,
          source: m.source,
        }))
    : []

  const categories = []
  if (diagnosisInfo.state === 'supported') categories.push('relevant')
  if (diagnosisInfo.state === 'notListed') categories.push('mismatch')
  if (allergy.length) categories.push('allergy')
  if (uniqueInteractions.length) categories.push('interaction')
  if (diagnosisInfo.state === 'unverified' || missing.length) categories.push('insufficient')
  categories.push('verify') // always: this is decision support, never clearance

  const concern =
    allergy.length > 0 ||
    contraindications.length > 0 ||
    duplicates.length > 0 ||
    uniqueInteractions.length > 0
  const status = concern
    ? 'concern'
    : missing.length > 0
      ? 'missing'
      : diagnosisInfo.state === 'supported'
        ? 'noIssue'
        : 'review'

  return {
    ...base,
    status,
    categories,
    verified: true,
    matched: found.generic,
    diagnosis: diagnosisInfo,
    allergy,
    interactions: uniqueInteractions,
    contraindications,
    duplicates,
    missing,
    warnings: found.warnings,
    alternatives,
    references: [{ source: CATALOGUE_SOURCE, note: 'Sample catalogue. Not a complete formulary.' }],
  }
}

/**
 * Adds what the optional external references say. Label text is matched to the other medicines by
 * plain string search, so a hit means "the label mentions it", not a clinical conclusion.
 */
export async function enrichReview(review, { external, others = [] }) {
  if (!external?.enabled || !review.verified) return { ...review, evidence: [] }
  const found = findMedicine(review.matched)
  const [ingredient, label] = await Promise.all([
    external.ingredient(found.generic.split(' + ')[0]),
    external.label(found.generic),
  ])
  const evidence = []
  if (ingredient)
    evidence.push({
      kind: 'ingredient',
      text: `Ingredient confirmed in RxNorm as "${ingredient.name}" (RxCUI ${ingredient.rxcui}).`,
      source: 'RxNorm (US National Library of Medicine)',
    })
  if (label) {
    const text = label.interactions.toLowerCase()
    for (const name of others) {
      const o = findMedicine(name)
      if (o && text.includes(o.generic.split(' ')[0].toLowerCase()))
        evidence.push({
          kind: 'labelInteraction',
          text: `The US label for ${found.generic} mentions ${o.generic} in its interaction section.`,
          source: label.source,
        })
    }
    if (label.indications)
      evidence.push({ kind: 'labelIndications', text: label.indications, source: label.source })
  }
  return { ...review, evidence }
}
