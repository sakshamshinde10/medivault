import { LANGUAGES, DEFAULT_LANGUAGE } from '@/lib/constants'

const localeFor = (lang) =>
  (LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES.find((l) => l.code === DEFAULT_LANGUAGE))
    .locale

const toDate = (value) => (value instanceof Date ? value : new Date(value))

/** "10 Mar 2026" */
export function formatDate(value, lang = DEFAULT_LANGUAGE) {
  if (!value) return null
  return new Intl.DateTimeFormat(localeFor(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(toDate(value))
}

/** "March 2026" */
export function formatMonthYear(value, lang = DEFAULT_LANGUAGE) {
  if (!value) return null
  return new Intl.DateTimeFormat(localeFor(lang), { month: 'long', year: 'numeric' }).format(
    toDate(value),
  )
}

/** "10 Mar 2026, 4:30 pm" */
export function formatDateTime(value, lang = DEFAULT_LANGUAGE) {
  if (!value) return null
  return new Intl.DateTimeFormat(localeFor(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(toDate(value))
}

export function formatNumber(value, lang = DEFAULT_LANGUAGE, options) {
  if (value === null || value === undefined) return null
  return new Intl.NumberFormat(localeFor(lang), options).format(value)
}

/** "in 2 hours" / "3 days ago" */
export function formatRelative(value, lang = DEFAULT_LANGUAGE) {
  const diffMs = toDate(value).getTime() - Date.now()
  const rtf = new Intl.RelativeTimeFormat(localeFor(lang), { numeric: 'auto' })
  const units = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ]
  for (const [unit, ms] of units) {
    if (Math.abs(diffMs) >= ms || unit === 'minute') {
      return rtf.format(Math.round(diffMs / ms), unit)
    }
  }
  return ''
}
