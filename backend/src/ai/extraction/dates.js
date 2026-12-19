const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const iso = (y, m, d) => {
  const date = new Date(Date.UTC(y, m - 1, d))
  const real =
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return real && y >= 1900 ? date.toISOString().slice(0, 10) : null
}
const fullYear = (y) => (y < 100 ? 2000 + y : y)

/** Reads the date formats seen on Indian medical documents. Day comes first (dd/mm/yyyy). */
export function parseLooseDate(text) {
  if (!text) return null
  const s = String(text).trim()
  let m
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return iso(+m[1], +m[2], +m[3])
  if ((m = /^(\d{1,2})[\s/.-](\d{1,2})[\s/.-](\d{2,4})$/.exec(s)))
    return iso(fullYear(+m[3]), +m[2], +m[1])
  if ((m = /^(\d{1,2})[\s/.-]([A-Za-z]{3,9})[\s/.,-]+(\d{2,4})$/.exec(s))) {
    const mon = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1
    return mon ? iso(fullYear(+m[3]), mon, +m[1]) : null
  }
  if ((m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})$/.exec(s))) {
    const mon = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1
    return mon ? iso(fullYear(+m[3]), mon, +m[2]) : null
  }
  return null
}

/** A document date must be real and not in the future (a day of slack for time zones). */
export const plausibleDate = (isoDate, now = new Date()) =>
  Boolean(isoDate) && new Date(`${isoDate}T00:00:00Z`) <= new Date(now.getTime() + 86_400_000)
