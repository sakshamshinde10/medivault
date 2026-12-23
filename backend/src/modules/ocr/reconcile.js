import { isPrescriptionClass, MEDICINE_KEYS } from './transcribe.js'
import { unionBox } from './vision.js'

/*
 * Field-by-field comparison of the multimodal reading with an independent text source (handwriting
 * OCR or a digital PDF's own text). Pure functions. A disagreement is kept, never averaged away,
 * and agreement only means the two readers saw the same thing, not that it is clinically right.
 *
 * Statuses: agree | single | conflict | ambiguous | unreadable | absent
 */

/** Harmless formatting only: case, spacing and the space between a number and its unit. */
export const normalise = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/(\d)\s+(?=(mg|mcg|µg|g|ml|iu|units?|%)\b)/g, '$1')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.,;:()-]+|[\s,;:()-]+$/g, '')
    .replace(/\.$/, '')

const PATTERNS = {
  strength: /(?<![\d.])(\d+(?:\.\d+)?|\.\d+)\s*(mg|mcg|µg|g|ml|iu|%)(?![a-z])/g,
  frequency:
    /(?<![\w-])([0-9½](?:-[0-9½]){2,3}|od|bd|bid|tds|tid|qid|hs|sos|stat|once daily|twice daily|thrice daily)(?![\w-])/g,
  duration: /(?<![\d.])\d+\s*(?:days?|weeks?|months?)(?![a-z])/g,
}
const tokens = (text, key) => [...normalise(text).matchAll(PATTERNS[key])].map((m) => m[0])

export function similarity(a, b) {
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = row
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length)
}

/** The run of words in a line that looks most like `value`. */
function closest(line, value) {
  const words = normalise(line).split(' ')
  const target = normalise(value)
  const size = target.split(' ').length
  let best = { text: '', score: 0 }
  for (let i = 0; i + size <= words.length; i++) {
    const text = words
      .slice(i, i + size)
      .join(' ')
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    const score = similarity(text, target)
    if (score > best.score) best = { text, score }
  }
  return best
}

/** Bounded on both sides, so "5 mg" is not found inside "0.5 mg" or "25 mg". */
export const contains = (line, value) => {
  const hay = ` ${normalise(line)} `
  const needle = normalise(value)
  if (!needle) return false
  const numeric = /^[.\d]/.test(needle)
  for (let at = hay.indexOf(needle); at > 0; at = hay.indexOf(needle, at + 1)) {
    const before = hay[at - 1]
    const after = hay[at + needle.length]
    const joined = numeric ? /[\d.]/.test(before) : /\p{L}/u.test(before)
    if (!joined && !/[\p{L}\p{N}]/u.test(after)) return true
  }
  return false
}

/** Says what kind of disagreement two readings have, for the reviewer. */
export function differenceFlags(a, b) {
  const flags = []
  const [x, y] = [normalise(a), normalise(b)]
  const digits = (s) => s.replace(/[^\d]/g, '')
  const number = (s) => s.match(/\d*\.?\d+/)?.[0] ?? ''
  if (number(x) && number(x) !== number(y) && digits(x) === digits(y)) flags.push('decimalPoint')
  const unit = (s) => s.match(/\d\s*(mg|mcg|µg|g|ml|iu|%)(?![a-z])/)?.[1]
  if (unit(x) && unit(y) && unit(x) !== unit(y)) flags.push('unit')
  return flags
}

const entry = (read, status, extra = {}) => ({
  value: read.value,
  status,
  candidates: (read.candidates ?? []).map((value) => ({ value, provider: 'gemini' })),
  flags: [],
  review: { status: 'pending' },
  ...extra,
})

/** Compares one field against the text line(s) the other source has for it. */
export function compareField(read, lines, key, ocrName) {
  if (read.status === 'absent') {
    // The other reader saw something the model did not.
    const found = PATTERNS[key] ? lines.flatMap((l) => tokens(l.text, key)) : []
    if (!found.length) return entry(read, 'absent')
    return entry(read, 'conflict', {
      candidates: found.map((value) => ({ value, provider: ocrName })),
    })
  }
  if (read.status !== 'read') {
    const result = entry(read, read.status)
    const found = PATTERNS[key] ? lines.flatMap((l) => tokens(l.text, key)) : []
    result.candidates.push(...found.map((value) => ({ value, provider: ocrName })))
    return result
  }
  if (!lines.length) return entry(read, 'single')
  if (lines.some((l) => contains(l.text, read.value))) return entry(read, 'agree')

  let other = null
  if (PATTERNS[key]) {
    const found = lines.flatMap((l) => tokens(l.text, key))
    const mine = tokens(read.value, key)
    if (mine.length && mine.every((t) => found.includes(t))) return entry(read, 'agree')
    other = found[0] ?? null
  } else {
    const best = lines.map((l) => closest(l.text, read.value)).sort((a, b) => b.score - a.score)[0]
    if (best?.score >= 0.6) other = best.text
  }
  if (!other) return entry(read, 'single')
  return entry(read, 'conflict', {
    candidates: [
      { value: read.value, provider: 'gemini' },
      { value: other, provider: ocrName },
    ],
    flags: differenceFlags(read.value, other),
  })
}

const geminiBox = (box) => {
  if (!box) return null
  const [y1, x1, y2, x2] = box.map((n) => Math.min(1, Math.max(0, n / 1000)))
  return x2 > x1 && y2 > y1 ? [x1, y1, x2 - x1, y2 - y1] : null
}

const lineScore = (line, medicine) => {
  const name = medicine.name.value ?? medicine.name.candidates?.[0]
  return name
    ? closest(line.text, name).score
    : similarity(normalise(line.text), normalise(medicine.rawLine))
}

/** A line that reads like a prescription line. Used to notice medicines the model skipped. */
const looksLikeMedicine = (text) =>
  /(^|\s)(tab|cap|syp|syr|inj)\.?\s/i.test(text) ||
  (tokens(text, 'strength').length > 0 && tokens(text, 'frequency').length > 0)

/**
 * transcription: the validated multimodal reading.
 * ocr: { name, pages: [{ lines: [{ text, box, confidence }] }] } or null when unavailable.
 */
export function reconcile(transcription, ocr) {
  const ocrName = ocr?.name ?? null
  const all = (ocr?.pages ?? []).flatMap((p, i) => p.lines.map((l) => ({ ...l, page: i + 1 })))
  const used = new Set()

  const header = (read) => {
    if (read.status !== 'read') return entry(read, read.status)
    const hit = all.find((l) => normalise(l.text).includes(normalise(read.value)))
    return entry(read, hit ? 'agree' : 'single', hit ? { page: hit.page, box: hit.box } : {})
  }

  const medicines = transcription.medicines.map((m, index) => {
    let best = null
    for (const [i, line] of all.entries()) {
      if (used.has(i)) continue
      const score = lineScore(line, m)
      if (score >= 0.6 && (!best || score > best.score)) best = { i, line, score }
    }
    const lines = []
    if (best) {
      used.add(best.i)
      lines.push(best.line)
      // Instructions are often written on the next line: take it if it is not another medicine.
      const next = all[best.i + 1]
      if (next && next.page === best.line.page && !looksLikeMedicine(next.text)) {
        used.add(best.i + 1)
        lines.push(next)
      }
    }
    const boxes = lines.filter((l) => l.box).map((l) => l.box)
    const union = unionBox(boxes.map(([x, y, w, h]) => [x, y, x + w, y + h]))
    const box = union
      ? [union[0], union[1], union[2] - union[0], union[3] - union[1]]
      : geminiBox(m.box)
    const confidence = best?.line.confidence ?? null
    return {
      id: `med_${index + 1}`,
      rawLine: m.rawLine,
      ocrLine: lines.map((l) => l.text).join(' ') || null,
      page: best?.line.page ?? m.page,
      box,
      boxSource: union ? ocrName : box ? 'gemini' : null,
      // Reported by the OCR engine for this line. Not a probability that the medicine is right.
      ocrConfidence: confidence,
      fields: Object.fromEntries(
        MEDICINE_KEYS.map((key) => [key, compareField(m[key], lines, key, ocrName)]),
      ),
    }
  })

  const missedLines = all
    .filter((l, i) => !used.has(i) && ocrName && looksLikeMedicine(l.text))
    .map((l) => ({ text: l.text, page: l.page, box: l.box }))

  return {
    documentClass: transcription.documentClass,
    prescription: isPrescriptionClass(transcription.documentClass),
    header: {
      doctorName: header(transcription.doctorName),
      facility: header(transcription.facility),
      date: header(transcription.date),
      patientName: header(transcription.patientName),
      followUp: header(transcription.followUp),
    },
    diagnosis: transcription.diagnosis.map(header),
    labTests: transcription.labTests.map(header),
    notes: transcription.notes.map(header),
    medicines,
    missedLines,
  }
}

export const CRITICAL_KEYS = ['name', 'strength', 'dosage', 'frequency']
export const needsAnotherLook = (medicine) =>
  CRITICAL_KEYS.some((k) =>
    ['conflict', 'ambiguous', 'unreadable'].includes(medicine.fields[k].status),
  )

/**
 * Folds a second look at a cropped line into the first result. New readings are added as
 * candidates. A lone reading can become "agree" only when the independent OCR confirms it on the
 * crop; a conflict or unclear field is never upgraded and always goes to the patient.
 */
export function mergeRegion(medicine, { transcription, ocr }) {
  const lines = ocr?.lines ?? []
  const again = transcription?.medicines?.[0]
  const fields = { ...medicine.fields }
  for (const key of MEDICINE_KEYS) {
    const current = fields[key]
    const candidates = [...current.candidates]
    const add = (value, provider) => {
      if (
        !candidates.some((c) => normalise(c.value) === normalise(value) && c.provider === provider)
      )
        candidates.push({ value, provider })
    }
    let { status } = current
    const second = again?.[key]
    if (second?.status === 'read') {
      add(second.value, 'gemini-region')
      if (current.value && normalise(second.value) !== normalise(current.value)) {
        add(current.value, 'gemini')
        status = 'conflict'
      }
    }
    if (
      status === 'single' &&
      current.value &&
      lines.some((l) => contains(l.text, current.value))
    ) {
      status = 'agree'
      add(current.value, `${ocr.name}-region`)
    }
    fields[key] = { ...current, status, candidates, rereadDone: true }
  }
  return { ...medicine, fields }
}
