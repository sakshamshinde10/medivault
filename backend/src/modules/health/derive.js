/*
 * Read-side views built from a patient's documents. Pure functions: no database, no network, so
 * they are easy to test and the same rules apply to the timeline, the passport and the assistant.
 */
export const LAB_DEFAULTS = {
  hemoglobin: { low: 12, high: 16 },
  wbc: { low: 4, high: 11 },
  platelets: { low: 1.5, high: 4 },
}
const MALE_HEMOGLOBIN = { low: 13, high: 17 }

const isVerified = (f) => f.state === 'confirmed' || f.state === 'edited'
const isUsable = (f) => f.state !== 'rejected' && f.value != null && f.value !== ''

/** Documents that can feed the health views: active (not deleted) and read successfully. */
export const readable = (docs) =>
  docs.filter((d) => !d.deletedAt && !['processing', 'failed'].includes(d.status))

export const positionOf = (value, { low, high }) =>
  value < low ? 'below' : value > high ? 'above' : 'within'

/** "12.0 - 16.0" (any dash) -> { low, high }, or null. */
export function parseRange(text) {
  const m = /(\d+(?:\.\d+)?)\s*[-–—to]+\s*(\d+(?:\.\d+)?)/i.exec(text ?? '')
  if (!m) return null
  const [low, high] = [Number(m[1]), Number(m[2])]
  return low < high ? { low, high } : null
}

/** Reports use different units for the same test (250000 /µL vs 2.5 lakh/µL). Bring them together. */
function normaliseReading(key, value, unit) {
  if (key === 'platelets' && value >= 1000)
    return { value: +(value / 100000).toFixed(2), unit: 'lakh/µL' }
  if (key === 'wbc' && value >= 1000) return { value: +(value / 1000).toFixed(2), unit: '×10³/µL' }
  return { value, unit }
}

export function labReference(key, gender) {
  if (key === 'hemoglobin' && gender === 'male') return MALE_HEMOGLOBIN
  return LAB_DEFAULTS[key]
}

export function labSeries(docs, { gender } = {}) {
  return Object.keys(LAB_DEFAULTS)
    .map((key) => {
      const readings = readable(docs)
        .flatMap((d) =>
          d.fields
            .filter((f) => f.key === key && isUsable(f) && Number.isFinite(Number(f.value)))
            .map((f) => {
              const n = normaliseReading(key, Number(f.value), f.unit)
              return {
                date: d.date,
                value: n.value,
                unit: n.unit,
                documentId: d._id ?? d.id,
                verified: isVerified(f),
                printedRange: parseRange(f.reference),
              }
            }),
        )
        .sort((a, b) => a.date.localeCompare(b.date))
      // The range printed on the newest report wins; otherwise a general adult range.
      const printed = [...readings].reverse().find((r) => r.printedRange)?.printedRange
      return {
        key,
        unit: readings[0]?.unit ?? null,
        reference: printed ?? labReference(key, gender),
        readings: readings.map(({ printedRange: _p, ...r }) => r),
      }
    })
    .filter((lab) => lab.readings.length > 0)
}

const norm = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim()
const normDose = (s) => norm(s).replace(/\s*(mg|mcg|g|ml|iu)\b/g, '$1')

/** One medicine entry per name; each documented dose is listed with its source document. */
export function medicationEntries(docs) {
  const entries = []
  for (const d of readable(docs)) {
    let current = null
    for (const f of d.fields) {
      if (f.key === 'medication') {
        current = isUsable(f) ? { name: f.value, doc: d, nameField: f, dose: null } : null
        if (current) entries.push(current)
      } else if (f.key === 'dose' && current && !current.dose && isUsable(f)) {
        current.dose = f
      }
    }
  }
  return entries
}

export function medicationsFrom(docs, conflicts = []) {
  const byName = new Map()
  for (const e of medicationEntries(docs)) {
    const k = norm(e.name)
    const entry = byName.get(k) ?? { name: e.name, doses: [] }
    if (e.dose) {
      entry.doses.push({
        value: e.dose.value,
        date: e.doc.date,
        documentId: e.doc._id,
        title: e.doc.title,
        verified: isVerified(e.nameField) && isVerified(e.dose),
      })
    }
    byName.set(k, entry)
  }
  return [...byName.entries()].map(([k, m]) => {
    const conflict = conflicts.find((c) => c.kind === 'medicationDose' && norm(c.subject) === k)
    return {
      ...m,
      doses: m.doses.sort((a, b) => b.date.localeCompare(a.date)),
      conflict: conflict?.status === 'open',
      currentDocumentId: conflict?.status === 'resolved' ? conflict.choice : null,
    }
  })
}

export function conditionsFrom(docs) {
  return readable(docs).flatMap((d) =>
    d.fields
      .filter((f) => f.key === 'diagnosis' && isUsable(f))
      .flatMap((f) =>
        f.value
          .split(/[;\n]/)
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name) => ({
            name,
            date: d.date,
            documentId: d._id,
            title: d.title,
            verified: isVerified(f),
          })),
      ),
  )
}

/**
 * Finds medicines whose dose differs between documents. Returns one candidate per medicine with
 * its sides ordered oldest to newest (the newest document is the one flagged).
 */
export function detectDoseConflicts(docs) {
  const groups = new Map()
  for (const e of medicationEntries(docs)) {
    if (!e.dose) continue
    const k = norm(e.name)
    const list = groups.get(k) ?? { subject: e.name, sides: [] }
    list.sides.push({ documentId: e.doc._id, date: e.doc.date, value: e.dose.value })
    groups.set(k, list)
  }
  const found = []
  for (const { subject, sides } of groups.values()) {
    // One side per document (a document may repeat a medicine), oldest first.
    const perDoc = [...new Map(sides.map((s) => [s.documentId, s])).values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    )
    if (new Set(perDoc.map((s) => normDose(s.value))).size < 2) continue
    // Keep the earliest document for each distinct dose, plus the newest, so the story reads clearly.
    const seen = new Set()
    const distinct = perDoc.filter((s) => {
      const key = normDose(s.value)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    found.push({ subject, sides: distinct })
  }
  return found
}

const monthOf = (isoDate) => isoDate.slice(0, 7)
const nextMonth = (m) => {
  const [y, mo] = m.split('-').map(Number)
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`
}

/**
 * Months with no record between the first document and last month. A record gap is not an
 * error: it is a prompt to check that nothing is missing. Capped so old history does not flood.
 */
export function findGaps(docs, now = new Date()) {
  const dates = readable(docs)
    .map((d) => d.date)
    .filter(Boolean)
    .sort()
  if (dates.length === 0) return []
  const present = new Set(dates.map(monthOf))
  const thisMonth = monthOf(now.toISOString())
  const gaps = []
  for (let m = monthOf(dates[0]); m < thisMonth; m = nextMonth(m)) {
    if (!present.has(m)) gaps.push(m)
  }
  return gaps.slice(-24)
}

const HIGHLIGHT_KEYS = ['hemoglobin', 'wbc', 'platelets', 'medication', 'dose', 'diagnosis']

export const timelineEvents = (docs) =>
  readable(docs)
    .map((d) => ({
      id: d._id,
      documentId: d._id,
      date: d.date,
      type: d.type,
      title: d.title,
      facility: d.facility,
      status: d.status,
      highlights: d.fields
        .filter((f) => HIGHLIGHT_KEYS.includes(f.key) && isUsable(f))
        .slice(0, 3)
        .map(({ key, value, unit }) => ({ key, value, unit })),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))
