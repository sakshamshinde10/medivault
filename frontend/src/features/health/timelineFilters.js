/* Pure filter logic for the timeline grid. Works on the events the timeline API already returns. */

export const DEFAULT_FILTERS = Object.freeze({
  type: 'all',
  status: 'all',
  range: 'all',
  from: '',
  to: '',
  query: '',
})

export const TYPE_OPTIONS = ['all', 'prescription', 'lab', 'discharge', 'diagnosis']
export const STATUS_OPTIONS = ['all', 'confirmed', 'needsReview', 'conflict']
export const RANGE_OPTIONS = ['all', '30d', '3m', '6m', 'custom']

const typeTests = {
  prescription: (e) => e.type === 'prescription',
  lab: (e) => e.type === 'bloodReport' || e.type === 'labResult',
  discharge: (e) => e.type === 'dischargeSummary',
  diagnosis: (e) => e.highlights.some((h) => h.key === 'diagnosis'),
}

const statusTests = {
  confirmed: (e) => e.status === 'confirmed',
  needsReview: (e) => e.status === 'needsReview' || e.status === 'extracted',
  conflict: (e) => e.status === 'conflict',
}

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function rangeBounds({ range, from, to }, now) {
  const start = new Date(now)
  if (range === '30d') start.setDate(start.getDate() - 30)
  else if (range === '3m') start.setMonth(start.getMonth() - 3)
  else if (range === '6m') start.setMonth(start.getMonth() - 6)
  else if (range === 'custom') return { min: from || null, max: to || null }
  else return { min: null, max: null }
  return { min: iso(start), max: null }
}

export const isFiltered = (f) =>
  f.type !== 'all' || f.status !== 'all' || f.range !== 'all' || f.query.trim() !== ''

export function filterEvents(events, filters, now = new Date()) {
  const { min, max } = rangeBounds(filters, now)
  const needle = filters.query.trim().toLowerCase()
  return events.filter((e) => {
    if (filters.type !== 'all' && !typeTests[filters.type](e)) return false
    if (filters.status !== 'all' && !statusTests[filters.status](e)) return false
    if (min && e.date < min) return false
    if (max && e.date > max) return false
    if (needle) {
      const text = [e.title, e.facility, e.type, ...e.highlights.map((h) => `${h.key} ${h.value}`)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!text.includes(needle)) return false
    }
    return true
  })
}

/** Groups newest-first events by "YYYY-MM". Returns [{ month, events }] newest month first. */
export function groupByMonth(events) {
  const map = new Map()
  for (const e of [...events].sort((a, b) => b.date.localeCompare(a.date))) {
    const month = e.date.slice(0, 7)
    if (!map.has(month)) map.set(month, [])
    map.get(month).push(e)
  }
  return [...map].map(([month, list]) => ({ month, events: list }))
}
