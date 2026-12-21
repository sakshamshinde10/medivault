import {
  LAB_DEFAULTS,
  conditionsFrom,
  findGaps,
  labReference,
  labSeries,
  parseRange,
  positionOf,
  readable,
} from '../health/derive.js'
import { parseAllergy } from '../health/health.service.js'

const MAX_SOURCES = 12
const MAX_TOTAL_CHARS = 6500
const LAB_KEYS = Object.keys(LAB_DEFAULTS)

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

const verificationOf = (state) => {
  if (state === 'confirmed') return 'patient_confirmed'
  if (state === 'edited') return 'patient_edited'
  return 'ai_extracted'
}

const verificationLabel = (v) => {
  switch (v) {
    case 'patient_confirmed':
      return 'patient-confirmed'
    case 'patient_edited':
      return 'patient-edited'
    case 'patient_reported':
      return 'patient-reported (profile)'
    case 'conflict':
      return 'conflicting across documents'
    case 'mixed':
      return 'includes AI-extracted unconfirmed values'
    default:
      return 'AI-extracted (unconfirmed)'
  }
}

const docVerification = (doc) => {
  const present = doc.fields.filter(
    (f) => f.state !== 'rejected' && f.value != null && f.value !== '',
  )
  if (present.length === 0) return 'ai_extracted'
  if (present.every((f) => f.state === 'confirmed')) return 'patient_confirmed'
  if (present.every((f) => f.state === 'confirmed' || f.state === 'edited')) return 'patient_edited'
  return 'ai_extracted'
}

const lineRef = (line) => (Number.isInteger(line) && line >= 0 ? `Line ${line + 1}` : null)

/** Extracts medication entries with any recorded dose, strength, frequency, duration or note. */
function detailedMedications(docs, conflicts) {
  const byName = new Map()
  for (const doc of readable(docs)) {
    let current = null
    for (const f of doc.fields) {
      if (f.state === 'rejected') continue
      if (f.key === 'medication' && f.value != null && f.value !== '') {
        current = {
          name: f.value,
          doc,
          nameField: f,
          details: {},
          fields: [f],
        }
        const key = norm(f.value)
        const group = byName.get(key) ?? { name: f.value, entries: [] }
        group.entries.push(current)
        byName.set(key, group)
      } else if (
        current &&
        ['strength', 'dose', 'frequency', 'duration', 'instructions'].includes(f.key) &&
        f.value != null &&
        f.value !== ''
      ) {
        if (!current.details[f.key]) {
          current.details[f.key] = f.value
          current.fields.push(f)
        }
      }
    }
  }
  return [...byName.entries()].map(([k, group]) => {
    const conflict = conflicts.find((c) => c.kind === 'medicationDose' && norm(c.subject) === k)
    return {
      name: group.name,
      conflict: conflict
        ? {
            status: conflict.status,
            choice: conflict.choice,
            sides: conflict.sides,
          }
        : null,
      entries: group.entries.sort((a, b) => (b.doc.date ?? '').localeCompare(a.doc.date ?? '')),
    }
  })
}

/**
 * Compact overview of what exists in this patient's records. Passed to Gemini's question
 * understanding step so it can plan minimal targeted retrieval without receiving full history.
 */
export function buildRecordCatalog({ docs, profile, conflicts, hasProcessing }) {
  const ok = readable(docs)
  const labs = labSeries(ok, { gender: profile?.gender })
  const meds = detailedMedications(ok, conflicts)
  const conditions = conditionsFrom(ok)
  return {
    documentCount: ok.length,
    hasProcessing,
    documents: ok
      .slice()
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
      .slice(0, 20)
      .map((d) => ({
        id: d._id,
        type: d.type,
        title: d.title,
        date: d.date,
        status: d.status,
      })),
    availableLabKeys: labs.map((l) => l.key),
    medicationNames: meds.map((m) => m.name),
    conditionCount: conditions.length,
    openConflicts: conflicts.filter((c) => c.status === 'open').length,
    profile: {
      hasBloodGroup: Boolean(profile?.bloodGroup),
      hasAllergies: Boolean(profile?.allergies?.length),
      hasConditions: Boolean(profile?.conditions?.length),
      hasMedications: Boolean(profile?.medications?.length),
      hasAgeOrGender: Boolean(profile?.dateOfBirth || profile?.gender),
    },
  }
}

/**
 * Combines targeted structured MongoDB facts and pgvector document passages into labeled source
 * blocks ([S1], [S2], ...) strictly scoped to the authenticated patient.
 */
export function buildEvidence({
  plan,
  docs,
  profile,
  conflicts,
  hasProcessing,
  passages = [],
  now = new Date(),
}) {
  const ok = readable(docs)
  const byId = new Map(ok.map((d) => [d._id, d]))
  const domains = new Set(plan.domains ?? [])
  const sources = []
  const seenKeys = new Set()
  let totalChars = 0

  const add = (source) => {
    if (sources.length >= MAX_SOURCES) return false
    const dedup = `${source.kind}:${source.documentId ?? 'passport'}:${source.section}:${source.lineRange ?? ''}`
    if (seenKeys.has(dedup)) return false
    const text = String(source.content ?? '').trim()
    if (!text) return false
    if (totalChars + text.length > MAX_TOTAL_CHARS && sources.length > 0) return false
    seenKeys.add(dedup)
    totalChars += text.length
    const id = `S${sources.length + 1}`
    sources.push({ ...source, id, content: text })
    return true
  }

  // Profile / patient-reported data (only when relevant).
  if (
    domains.has('profile') ||
    domains.has('bloodGroup') ||
    domains.has('allergies') ||
    domains.has('missingInfo') ||
    (domains.has('conditions') && profile?.conditions?.length) ||
    (domains.has('medications') && profile?.medications?.length)
  ) {
    const lines = []
    if (
      profile?.bloodGroup &&
      (domains.has('bloodGroup') || domains.has('profile') || domains.has('missingInfo'))
    ) {
      lines.push(`Blood group: ${profile.bloodGroup}`)
    } else if (domains.has('bloodGroup') || domains.has('missingInfo')) {
      lines.push('Blood group: not recorded in profile')
    }
    if (domains.has('allergies') || domains.has('profile') || domains.has('missingInfo')) {
      const allergies = (profile?.allergies ?? []).map(parseAllergy)
      if (allergies.length > 0) {
        lines.push(
          `Patient-reported allergies: ${allergies
            .map((a) => (a.reaction ? `${a.substance} (reaction: ${a.reaction})` : a.substance))
            .join('; ')}`,
        )
      } else {
        lines.push('Allergies: none recorded in profile')
      }
    }
    if (profile?.conditions?.length && (domains.has('conditions') || domains.has('profile'))) {
      lines.push(`Patient-reported conditions: ${profile.conditions.join('; ')}`)
    }
    if (profile?.medications?.length && (domains.has('medications') || domains.has('profile'))) {
      lines.push(`Patient-reported medicines: ${profile.medications.join('; ')}`)
    }
    if (profile?.dateOfBirth && domains.has('profile')) {
      lines.push(`Date of birth: ${profile.dateOfBirth}`)
    }
    if (profile?.gender && (domains.has('profile') || domains.has('labs'))) {
      lines.push(`Gender: ${profile.gender}`)
    }
    if (lines.length > 0) {
      add({
        kind: 'passport',
        documentId: null,
        title: 'Health profile',
        date: null,
        lineRange: null,
        page: null,
        section: 'profile',
        verification: 'patient_reported',
        content: `Source: Health profile [patient-reported]\n${lines.join('\n')}`,
      })
    }
  }

  // Structured Lab Results (exact values, units, printed/default ranges, deltas, source doc).
  if (domains.has('labs')) {
    const requestedKeys =
      plan.labKeys?.length > 0 ? plan.labKeys.filter((k) => LAB_KEYS.includes(k)) : LAB_KEYS
    const allLabs = labSeries(ok, { gender: profile?.gender }).filter((l) =>
      requestedKeys.includes(l.key),
    )
    for (const lab of allLabs) {
      const readings = plan.compareHistory ? lab.readings : lab.readings.slice(-2) // latest + previous for context without dumping years of data
      for (const r of readings) {
        const doc = byId.get(r.documentId)
        if (!doc) continue
        const field = doc.fields.find((f) => f.key === lab.key && f.state !== 'rejected')
        const printed = field?.reference ?? null
        const range = parseRange(printed) ?? lab.reference ?? labReference(lab.key, profile?.gender)
        const pos = range ? positionOf(r.value, range) : null
        const vStatus = field ? verificationOf(field.state) : 'ai_extracted'
        const lowConf = field?.confidence != null && field.confidence < 0.7
        const line = field ? lineRef(field.line) : null
        const parts = [
          `Document: ${doc.title} (${doc.type}, dated ${doc.date}${doc.facility ? `, ${doc.facility}` : ''})`,
          `Test: ${lab.key}`,
          `Value: ${r.value}${r.unit ? ` ${r.unit}` : ''}`,
          printed
            ? `Printed reference range: ${printed}`
            : range
              ? `General adult reference range: ${range.low}–${range.high}${r.unit ? ` ${r.unit}` : ''}`
              : null,
          pos ? `Position vs range: ${pos}` : null,
          `Verification: ${verificationLabel(vStatus)}${lowConf ? ' — LOW reading confidence, text may have been unclear' : ''}`,
          line ? `Source location: ${line}` : null,
        ].filter(Boolean)
        add({
          kind: 'document',
          documentId: doc._id,
          title: doc.title,
          date: doc.date,
          lineRange: line,
          page: doc.sourcePages?.[field?.line] ?? null,
          section: `lab:${lab.key}`,
          verification: vStatus,
          confidence: typeof field?.confidence === 'number' ? field.confidence : null,
          content: parts.join('\n'),
        })
      }
      if (lab.readings.length >= 2) {
        const latest = lab.readings.at(-1)
        const previous = lab.readings.at(-2)
        const delta = +(latest.value - previous.value).toFixed(2)
        const docLatest = byId.get(latest.documentId)
        if (docLatest) {
          add({
            kind: 'document',
            documentId: docLatest._id,
            title: docLatest.title,
            date: docLatest.date,
            lineRange: null,
            page: null,
            section: `lab-calc:${lab.key}`,
            verification: latest.verified && previous.verified ? 'patient_confirmed' : 'mixed',
            content: [
              `Calculated comparison for ${lab.key}:`,
              `Previous: ${previous.value}${previous.unit ? ` ${previous.unit}` : ''} on ${previous.date}`,
              `Latest: ${latest.value}${latest.unit ? ` ${latest.unit}` : ''} on ${latest.date}`,
              `Change: ${delta > 0 ? '+' : ''}${delta}${latest.unit ? ` ${latest.unit}` : ''} (from ${previous.date} to ${latest.date})`,
            ].join('\n'),
          })
        }
      }
    }
  }

  // Structured Medications & Dose Conflicts.
  if (domains.has('medications') || domains.has('conflicts')) {
    const meds = detailedMedications(ok, conflicts)
    const terms = (plan.medicationTerms ?? []).map(norm).filter(Boolean)
    const selected = meds.filter((m) => {
      if (domains.has('conflicts') && !domains.has('medications')) {
        return Boolean(m.conflict)
      }
      if (terms.length === 0) return true
      return terms.some((t) => norm(m.name).includes(t) || t.includes(norm(m.name)))
    })
    const list = selected.length > 0 ? selected : meds.filter((m) => m.conflict)
    for (const med of list) {
      for (const entry of med.entries) {
        const d = entry.details
        const vStatus = entry.fields.every((f) => f.state === 'confirmed' || f.state === 'edited')
          ? 'patient_confirmed'
          : 'ai_extracted'
        const fieldConfs = entry.fields
          .map((f) => f.confidence)
          .filter((c) => typeof c === 'number' && Number.isFinite(c))
        const minConf = fieldConfs.length > 0 ? Math.min(...fieldConfs) : null
        const lowConf = minConf != null && minConf < 0.7
        const line = lineRef(entry.nameField.line)
        const lines = [
          `Document: ${entry.doc.title} (${entry.doc.type}, dated ${entry.doc.date}${entry.doc.facility ? `, ${entry.doc.facility}` : ''})`,
          `Medicine: ${med.name}`,
          d.strength ? `Strength: ${d.strength}` : null,
          d.dose ? `Dose: ${d.dose}` : 'Dose: not recorded in this document',
          d.frequency ? `Frequency: ${d.frequency}` : null,
          d.duration ? `Duration: ${d.duration}` : null,
          d.instructions ? `Instructions: ${d.instructions}` : null,
          med.conflict?.status === 'open'
            ? `CONFLICT FLAG: Different doses recorded across documents (${med.conflict.sides
                .map((s) => `${s.value} on ${s.date}`)
                .join(' vs ')}). Do not pick one as correct.`
            : med.conflict?.status === 'resolved'
              ? `Previously flagged dose difference (marked resolved by patient; choice documentId: ${med.conflict.choice}).`
              : null,
          `Verification: ${verificationLabel(vStatus)}${lowConf ? ' — LOW reading confidence, text may have been unclear' : ''}`,
          line ? `Source location: ${line}` : null,
        ].filter(Boolean)
        add({
          kind: 'document',
          documentId: entry.doc._id,
          title: entry.doc.title,
          date: entry.doc.date,
          lineRange: line,
          page: null,
          section: `med:${norm(med.name)}`,
          verification: med.conflict?.status === 'open' ? 'conflict' : vStatus,
          confidence: minConf,
          content: lines.join('\n'),
        })
      }
    }
  }

  // Structured Diagnoses / Conditions from documents.
  if (domains.has('conditions')) {
    for (const doc of ok) {
      for (const f of doc.fields) {
        if (f.key !== 'diagnosis' || f.state === 'rejected' || !f.value) continue
        const vStatus = verificationOf(f.state)
        const line = lineRef(f.line)
        add({
          kind: 'document',
          documentId: doc._id,
          title: doc.title,
          date: doc.date,
          lineRange: line,
          page: null,
          section: `dx:${f.id}`,
          verification: vStatus,
          confidence: typeof f.confidence === 'number' ? f.confidence : null,
          content: [
            `Document: ${doc.title} (${doc.type}, dated ${doc.date}${doc.facility ? `, ${doc.facility}` : ''})`,
            `Recorded diagnosis / condition: ${f.value}`,
            `Verification: ${verificationLabel(vStatus)}${f.confidence != null && f.confidence < 0.7 ? ' — LOW reading confidence' : ''}`,
            line ? `Source location: ${line}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
        })
      }
    }
  }

  // Hospital visits / discharge summaries.
  if (domains.has('hospitalVisits')) {
    const visits = ok
      .filter((d) => d.type === 'dischargeSummary')
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
      .slice(0, 5)
    for (const doc of visits) {
      const details = doc.fields
        .filter((f) => f.state !== 'rejected' && f.value != null && f.value !== '')
        .map(
          (f) =>
            `${f.key}: ${f.value}${f.unit ? ` ${f.unit}` : ''} [${verificationLabel(verificationOf(f.state))}]`,
        )
      add({
        kind: 'document',
        documentId: doc._id,
        title: doc.title,
        date: doc.date,
        lineRange: null,
        page: null,
        section: 'hospitalVisit',
        verification: docVerification(doc),
        content: [
          `Discharge summary: ${doc.title} (dated ${doc.date}${doc.facility ? `, ${doc.facility}` : ''})`,
          ...details,
        ].join('\n'),
      })
    }
  }

  // Specific document overview / counts / missing info.
  if (domains.has('documents') || domains.has('missingInfo')) {
    const sorted = ok.slice().sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    const pending = sorted.filter((d) =>
      d.fields.some((f) => f.state === 'extracted' && f.value != null && f.value !== ''),
    )
    const gaps = findGaps(ok, now)
    const summaryLines = [
      `Total readable documents: ${ok.length}`,
      hasProcessing ? 'Documents currently still being processed: yes' : null,
      sorted.length > 0
        ? `Documents: ${sorted
            .slice(0, 10)
            .map((d) => `${d.title} (${d.type}, ${d.date}, status: ${d.status})`)
            .join('; ')}`
        : 'Documents: none uploaded yet',
      pending.length > 0
        ? `Awaiting patient confirmation: ${pending.map((d) => `${d.title} (${d.date})`).join('; ')}`
        : 'Awaiting patient confirmation: none',
      gaps.length > 0 ? `Months with no uploaded documents: ${gaps.join(', ')}` : null,
      domains.has('missingInfo')
        ? `Missing profile/record categories: ${
            [
              !profile?.bloodGroup && 'blood group',
              !profile?.allergies?.length && 'allergies',
              !ok.some((d) => d.type === 'bloodReport') && 'blood report / lab results',
              !ok.some((d) => d.type === 'prescription') && 'prescription / medicines',
              !ok.some((d) => d.type === 'dischargeSummary') && 'hospital discharge summary',
            ]
              .filter(Boolean)
              .join(', ') || 'none obvious'
          }`
        : null,
    ].filter(Boolean)
    add({
      kind: 'passport',
      documentId: null,
      title: 'Records overview',
      date: sorted[0]?.date ?? null,
      lineRange: null,
      page: null,
      section: 'recordsOverview',
      verification: pending.length > 0 ? 'mixed' : 'patient_confirmed',
      content: summaryLines.join('\n'),
    })
  }

  // Vector-retrieved document passages (semantic context from PostgreSQL/pgvector).
  for (const p of passages) {
    const doc = byId.get(p.documentId)
    if (!doc) continue
    const lineRange = p.lineRange ?? null
    add({
      kind: 'document',
      documentId: doc._id,
      title: doc.title,
      date: doc.date,
      lineRange,
      page: p.page ?? null,
      section: `chunk:${p.id}`,
      verification: docVerification(doc),
      similarity: typeof p.similarity === 'number' ? p.similarity : null,
      content: [
        `Document passage from ${doc.title} (${doc.type}, dated ${doc.date}${lineRange ? `, ${lineRange}` : ''}) [${verificationLabel(docVerification(doc))}]:`,
        p.content,
      ].join('\n'),
    })
  }

  return sources
}
