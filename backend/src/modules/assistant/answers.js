/*
 * The assistant's record-answering engine. Pure functions: no database, no network, no model.
 *
 *   resolveIntent  what is the patient asking about (rules, in English, Hindi and Marathi)
 *   buildAnswer    exact, cited answers from the patient's structured records
 *   suggest        2-3 follow-up questions that the records can actually answer
 *
 * Numbers, dates, names and sources come only from the records passed in. The model is never asked
 * for them. Wording is done by the client from this structure, so every language reads naturally.
 * (A copy of this file runs the demo mock API; keep the two identical.)
 */

export const LAB_KEYS = ['hemoglobin', 'wbc', 'platelets']

const RE = {
  urgent:
    /chest pain|can.?t breathe|cannot breathe|difficulty breathing|short(ness)? of breath|unconscious|severe bleeding|heart attack|stroke|seizure|suicid|overdose|सीने में दर्द|सांस (लेने|नहीं)|छातीत दुखत|श्वास घेता/i,
  bloodGroup: /blood group|blood type|ब्लड ग्रुप|रक्त ?समूह|रक्त ?गट|ब्लड ग्रूप/i,
  visit:
    /(prepare|summar|discuss|talk|ask|ready|brief).{0,40}(doctor|appointment|physician)|(doctor|appointment).{0,30}(summary|prepare|questions)|डॉक्टर.{0,30}(सारांश|तैयार|सवाल|चर्चा)|डॉक्टरां.{0,30}(सारांश|तयार|प्रश्न|चर्चा)/i,
  missing:
    /missing|incomplete|not (been )?(recorded|found|added)|what (information|info|else).{0,20}(need|lack|miss)|कमी|अधूरी|नहीं मिली|गहाळ|अपूर्ण/i,
  report:
    /(explain|summar|what does|what do|say|tell me about|understand|read|समझ|बताओ|बताइए|सांग|समजाव|सारांश).{0,40}(report|discharge|prescription|blood|cbc|test|रिपोर्ट|डिस्चार्ज|पर्चा|प्रिस्क्रिप्शन|अहवाल)|(blood|lab) report|discharge summary/i,
  records:
    /how many (documents?|reports?|records?|files?)|uploaded|when was my (last|latest|most recent) (report|document|test)|(last|latest) (report|document|upload)|need.{0,25}(confirm|review)|waiting|pending|कितने|अपलोड|पुष्टि|कितीही|किती/i,
  compare:
    /better|worse|improv|increas|decreas|chang|compar|previous|before|earlier|trend|last time|बेहतर|बदल|पिछ|तुलना|सुधार|पूर्वी|आधी|अगोदर|बदला/i,
  lab: /hemoglobin|haemoglobin|anaemi|anemi|\bhb\b|wbc|white blood|platelet|हीमोग्लोबिन|हिमोग्लोबिन|प्लेटलेट|हीमोग्लोबीन/i,
  conflict:
    /differ|conflict|disagree|two .{0,20}dos|different dos|why.{0,30}(two|different)|अलग|दो .{0,20}मात्रा|वेगळ|दोन/i,
  medication: /metformin|medic|medicine|dose|dosage|tablet|drug|prescri|दवा|दवाई|औषध|मात्रा|गोळ/i,
  allergy: /allerg|एलर्जी|ॲलर्जी|अलर्जी|ऍलर्जी/i,
  condition: /diagnos|diabet|condition|sugar|निदान|मधुमेह|आजार|बीमारी/i,
  hospital:
    /hospital|admitted|admission|hospitali[sz]|surgery|discharge|last visit|भर्ती|अस्पताल|रुग्णालय|दाखल/i,
  general:
    /^(what is|what are|what causes|why does|why do|how do|how can|how to|is it normal|can i|should i|क्या है|क्यों|कैसे|म्हणजे काय|का होते|कसे)/i,
  recordWords: /latest|recent|last|report|result|reading|prescri|document|record|तुलना|रिपोर्ट/i,
  mine: /\b(my|mine|me|i)\b|मेरा|मेरी|मेरे|माझ|मला|मी/i,
}

const labKeyIn = (q) =>
  /platelet|प्लेटलेट/i.test(q)
    ? 'platelets'
    : /wbc|white blood/i.test(q)
      ? 'wbc'
      : /hemoglobin|haemoglobin|anaemi|anemi|\bhb\b|हीमोग्लोबिन|हिमोग्लोबिन|हीमोग्लोबीन/i.test(q)
        ? 'hemoglobin'
        : null

const docKindIn = (q) =>
  /discharge|डिस्चार्ज/i.test(q)
    ? 'discharge'
    : /prescription|पर्चा|प्रिस्क्रिप्शन/i.test(q)
      ? 'prescription'
      : /blood|cbc|lab|test|रक्त|ब्लड/i.test(q)
        ? 'blood'
        : 'latest'

/** What the question is about. `explicit` is a suggestion the patient tapped: trusted as is. */
export function resolveIntent(question, { explicit, history = [] } = {}) {
  if (explicit?.type) return explicit
  const q = String(question ?? '')
  const lastTopic = history.at(-1)

  if (RE.urgent.test(q)) return { type: 'urgent' }
  if (RE.bloodGroup.test(q)) return { type: 'bloodGroup' }
  if (RE.visit.test(q)) return { type: 'visit' }
  if (RE.missing.test(q)) return { type: 'missing' }
  if (RE.report.test(q)) return { type: 'report', key: docKindIn(q) }
  if (RE.records.test(q)) return { type: 'records' }
  if (RE.general.test(q.trim()) && !RE.mine.test(q) && !RE.recordWords.test(q)) {
    return { type: 'general' }
  }

  const labKey = labKeyIn(q)
  if (RE.compare.test(q)) {
    if (labKey) return { type: 'labCompare', key: labKey }
    if (lastTopic && (lastTopic.type === 'lab' || lastTopic.type === 'labCompare')) {
      return { type: 'labCompare', key: lastTopic.key ?? 'hemoglobin' }
    }
    if (lastTopic?.type === 'medication' || lastTopic?.type === 'medicationConflict') {
      return { type: 'medicationConflict' }
    }
  }
  if (labKey || RE.lab.test(q)) return { type: 'lab', key: labKey ?? 'hemoglobin' }
  if (RE.medication.test(q)) {
    return { type: RE.conflict.test(q) ? 'medicationConflict' : 'medication' }
  }
  if (RE.conflict.test(q) && lastTopic?.type.startsWith('medication')) {
    return { type: 'medicationConflict' }
  }
  if (RE.allergy.test(q)) return { type: 'allergy' }
  if (RE.hospital.test(q)) return { type: 'hospital' }
  if (RE.condition.test(q)) return { type: 'condition' }
  return { type: 'retrieval' }
}

// ---- helpers --------------------------------------------------------------------------------

const parseRange = (text) => {
  const m = /(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)/.exec(text ?? '')
  return m && Number(m[1]) < Number(m[2]) ? { low: Number(m[1]), high: Number(m[2]) } : null
}
const positionOf = (value, { low, high }) =>
  value < low ? 'below' : value > high ? 'above' : 'within'
const verifiedState = (f) => f.state === 'confirmed' || f.state === 'edited'
const isPendingField = (f) => f.state === 'extracted' && f.value != null && f.value !== ''
export const pendingDocs = (docs) => docs.filter((d) => d.fields.some(isPendingField))

const notFound = (reason = null, topic = null) => ({
  type: 'notFound',
  data: { reason, topic },
  citations: [],
  uncertain: null,
  topic: topic ? { type: topic } : null,
})

/** ctx: { docs, labs, medications, conditions, allergies, profile, hasProcessing } */
export function buildAnswer(intent, ctx) {
  const { docs, labs, medications, conditions, allergies, profile } = ctx
  const byId = new Map(docs.map((d) => [d.id, d]))
  const cite = (id) => {
    const d = byId.get(id)
    return d ? { kind: 'document', documentId: id, title: d.title, date: d.date } : null
  }
  const cites = (ids) => [...new Set(ids)].map(cite).filter(Boolean)
  const empty = docs.length === 0
  const missing = (topic) =>
    notFound(empty ? (ctx.hasProcessing ? 'processing' : 'noDocuments') : 'notInRecords', topic)

  switch (intent.type) {
    case 'urgent':
      return {
        type: 'urgent',
        data: null,
        citations: [],
        uncertain: null,
        topic: { type: 'urgent' },
      }
    case 'visit':
      return { type: 'visit', data: null, citations: [], uncertain: null, topic: { type: 'visit' } }

    case 'bloodGroup': {
      if (!profile?.bloodGroup) return notFound('notInRecords', 'bloodGroup')
      return {
        type: 'bloodGroup',
        data: { bloodGroup: profile.bloodGroup },
        citations: [{ kind: 'passport' }],
        uncertain: null,
        topic: { type: 'bloodGroup' },
      }
    }

    case 'lab':
    case 'labCompare': {
      const lab = labs.find((l) => l.key === (intent.key ?? 'hemoglobin'))
      if (!lab) return missing('lab')
      const latest = lab.readings.at(-1)
      const previous = lab.readings.length > 1 ? lab.readings.at(-2) : null
      const used = intent.type === 'lab' ? [latest] : previous ? [previous, latest] : [latest]
      return {
        type: intent.type,
        data: {
          key: lab.key,
          unit: lab.unit,
          reference: lab.reference,
          latest,
          previous,
          earlier: lab.readings.slice(0, -1),
          position: positionOf(latest.value, lab.reference),
        },
        citations: cites(used.map((r) => r.documentId)),
        uncertain: used.some((r) => !r.verified) ? 'unconfirmed' : null,
        topic: { type: intent.type, key: lab.key },
      }
    }

    case 'report': {
      const pick = {
        discharge: (d) => d.type === 'dischargeSummary',
        prescription: (d) => d.type === 'prescription',
        blood: (d) => d.type === 'bloodReport' || d.type === 'labResult',
        latest: () => true,
      }[intent.key ?? 'latest']
      const doc = [...docs].filter(pick).sort((a, b) => b.date.localeCompare(a.date))[0]
      if (!doc) return missing('report')
      const fields = doc.fields
        .filter((f) => f.state !== 'rejected' && f.value != null && f.value !== '')
        .map((f) => {
          const range =
            parseRange(f.reference) ?? labs.find((l) => l.key === f.key)?.reference ?? null
          const n = Number(f.value)
          return {
            key: f.key,
            value: f.value,
            unit: f.unit,
            reference: f.reference,
            position: range && Number.isFinite(n) ? positionOf(n, range) : null,
            verified: verifiedState(f),
          }
        })
      return {
        type: 'report',
        data: {
          document: {
            id: doc.id,
            title: doc.title,
            type: doc.type,
            date: doc.date,
            facility: doc.facility,
          },
          fields,
        },
        citations: cites([doc.id]),
        uncertain: fields.some((f) => !f.verified) ? 'unconfirmed' : null,
        topic: { type: 'report', key: intent.key ?? 'latest' },
      }
    }

    case 'medication':
    case 'medicationConflict': {
      if (medications.length === 0) return missing('medication')
      const doses = medications.flatMap((m) => m.doses)
      const used =
        intent.type === 'medicationConflict' ? medications.filter((m) => m.conflict) : medications
      return {
        type: intent.type,
        data: {
          medications: intent.type === 'medicationConflict' && used.length ? used : medications,
        },
        citations: cites(
          (used.length ? used.flatMap((m) => m.doses) : doses).map((d) => d.documentId),
        ),
        uncertain: medications.some((m) => m.conflict)
          ? 'conflict'
          : doses.some((d) => !d.verified)
            ? 'unconfirmed'
            : null,
        topic: { type: intent.type },
      }
    }

    case 'allergy':
      if (allergies.length === 0) return notFound('notInRecords', 'allergy')
      return {
        type: 'allergy',
        data: { allergies },
        citations: [{ kind: 'passport' }],
        uncertain: null,
        topic: { type: 'allergy' },
      }

    case 'condition':
      if (conditions.length === 0) return missing('condition')
      return {
        type: 'condition',
        data: { conditions },
        citations: cites(conditions.map((c) => c.documentId)),
        uncertain: conditions.some((c) => !c.verified) ? 'unconfirmed' : null,
        topic: { type: 'condition' },
      }

    case 'hospital': {
      const visits = docs
        .filter((d) => d.type === 'dischargeSummary')
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((d) => ({
          documentId: d.id,
          title: d.title,
          facility: d.facility,
          date: d.date,
          verified: !pendingDocs([d]).length,
        }))
      if (visits.length === 0) return missing('hospital')
      return {
        type: 'hospital',
        data: { visits },
        citations: cites(visits.slice(0, 1).map((v) => v.documentId)),
        uncertain: visits[0].verified ? null : 'unconfirmed',
        topic: { type: 'hospital' },
      }
    }

    case 'records': {
      if (empty) return missing('records')
      const latest = [...docs].sort((a, b) => b.date.localeCompare(a.date))[0]
      const pending = pendingDocs(docs)
      return {
        type: 'records',
        data: {
          total: docs.length,
          latest: { id: latest.id, title: latest.title, date: latest.date },
          pending: pending.map((d) => ({ id: d.id, title: d.title, date: d.date })),
          processing: ctx.hasProcessing,
        },
        citations: [],
        uncertain: null,
        topic: { type: 'records' },
      }
    }

    case 'missing': {
      const gaps = []
      if (!profile?.bloodGroup) gaps.push('bloodGroup')
      if (allergies.length === 0) gaps.push('allergies')
      if (medications.length === 0) gaps.push('medications')
      if (conditions.length === 0) gaps.push('conditions')
      if (labs.length === 0) gaps.push('labs')
      if (!docs.some((d) => d.type === 'dischargeSummary')) gaps.push('hospital')
      return {
        type: 'missing',
        data: { gaps, pending: pendingDocs(docs).length, total: docs.length },
        citations: [],
        uncertain: null,
        topic: { type: 'missing' },
      }
    }

    default:
      return null
  }
}

// ---- follow-up suggestions ------------------------------------------------------------------

const same = (a, b) => a.type === b.type && (a.key ?? null) === (b.key ?? null)

/**
 * Up to three follow-ups the records can answer, skipping anything already asked this session.
 * Nothing is suggested that would come back empty.
 */
export function suggest(result, ctx, history = []) {
  if (result.type === 'urgent') return []
  const { docs, labs, medications, conditions, allergies } = ctx
  const hasConflict = medications.some((m) => m.conflict)
  const labOf = (key) => labs.find((l) => l.key === key)
  const otherLab = (key) => labs.find((l) => l.key !== key)
  const hasReport = docs.length > 0
  const pending = pendingDocs(docs).length

  const options = {
    lab: [
      labOf(result.topic?.key)?.readings.length > 1 && {
        type: 'labCompare',
        key: result.topic?.key,
      },
      hasReport && { type: 'report', key: 'blood' },
      otherLab(result.topic?.key) && { type: 'lab', key: otherLab(result.topic?.key).key },
      { type: 'visit' },
    ],
    labCompare: [
      hasReport && { type: 'report', key: 'blood' },
      otherLab(result.topic?.key) && { type: 'lab', key: otherLab(result.topic?.key).key },
      { type: 'visit' },
    ],
    report: [
      labs[0] && { type: 'lab', key: labs[0].key },
      labs[0]?.readings.length > 1 && { type: 'labCompare', key: labs[0].key },
      medications.length > 0 && { type: 'medication' },
      { type: 'visit' },
    ],
    medication: [
      hasConflict && { type: 'medicationConflict' },
      conditions.length > 0 && { type: 'condition' },
      allergies.length > 0 && { type: 'allergy' },
      { type: 'visit' },
    ],
    medicationConflict: [
      { type: 'medication' },
      docs.some((d) => d.type === 'dischargeSummary') && { type: 'report', key: 'discharge' },
      { type: 'visit' },
    ],
    allergy: [
      medications.length > 0 && { type: 'medication' },
      conditions.length > 0 && { type: 'condition' },
      { type: 'visit' },
    ],
    condition: [
      medications.length > 0 && { type: 'medication' },
      docs.some((d) => d.type === 'dischargeSummary') && { type: 'report', key: 'discharge' },
      { type: 'visit' },
    ],
    hospital: [
      { type: 'report', key: 'discharge' },
      medications.length > 0 && { type: 'medication' },
      conditions.length > 0 && { type: 'condition' },
    ],
    bloodGroup: [
      allergies.length > 0 && { type: 'allergy' },
      medications.length > 0 && { type: 'medication' },
      { type: 'records' },
      { type: 'missing' },
    ],
    records: [
      pending > 0 && { type: 'report', key: 'latest' },
      { type: 'missing' },
      labs[0] && { type: 'lab', key: labs[0].key },
    ],
    missing: [
      { type: 'records' },
      hasReport && { type: 'report', key: 'latest' },
      { type: 'visit' },
    ],
    visit: [{ type: 'missing' }, medications.length > 0 && { type: 'medication' }],
    notFound: [
      { type: 'records' },
      { type: 'missing' },
      medications.length > 0 && { type: 'medication' },
    ],
    text: [{ type: 'records' }, { type: 'missing' }, { type: 'visit' }],
    general: [
      { type: 'records' },
      medications.length > 0 && { type: 'medication' },
      { type: 'visit' },
    ],
  }

  const asked = history
  return (options[result.type] ?? options.notFound)
    .filter(Boolean)
    .filter((s) => !asked.some((h) => same(h, s)) && !(result.topic && same(result.topic, s)))
    .slice(0, 3)
}
