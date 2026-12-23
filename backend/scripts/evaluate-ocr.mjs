/*
 * Measures prescription reading on a labelled set. Sends every file to the configured providers, so
 * use only synthetic or properly authorised, de-identified documents.
 *
 *   node --env-file=.env scripts/evaluate-ocr.mjs <dir>              evaluate <dir>/manifest.json
 *   node --env-file=.env scripts/evaluate-ocr.mjs <dir> --synthetic  first create a small set there
 *
 * manifest.json: [{ "file": "a.png", "category": "printed", "text": "full transcription",
 *   "medicines": [{ "name": "", "strength": "", "frequency": "", "duration": "" | null }] }]
 * A null value means "not legible / not written": reporting a value there counts as wrong.
 *
 * Synthetic pages use handwriting-style FONTS. They exercise the pipeline; they say nothing about
 * accuracy on real doctors' handwriting.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { createAiProviders } from '../src/ai/providers/factory.js'
import { loadConfig } from '../src/config/env.js'
import { loadPages, enhance, cropRegion } from '../src/modules/ocr/pages.js'
import {
  mergeRegion,
  needsAnotherLook,
  normalise,
  reconcile,
} from '../src/modules/ocr/reconcile.js'
import { transcribe } from '../src/modules/ocr/transcribe.js'
import { createVisionProvider } from '../src/modules/ocr/vision.js'

const KEYS = ['name', 'strength', 'frequency', 'duration']
const dir = path.resolve(process.argv[2] ?? 'ocr-eval')

async function synthesise() {
  const sets = [
    [
      ['Metformin', '500 mg', '1-0-1', '30 days'],
      ['Amoxicillin', '250 mg', 'TDS', '5 days'],
    ],
    [
      ['Amlodipine', '2.5 mg', 'OD', '14 days'],
      ['Paracetamol', '650 mg', 'SOS', null],
    ],
  ]
  const styles = {
    printed: { font: 'Arial', size: 40, blur: 0, angle: 0, ink: '#111' },
    handwritingFont: { font: 'Segoe Print, Ink Free', size: 40, blur: 0, angle: 1, ink: '#1a2a6c' },
    difficultFont: { font: 'Segoe Script', size: 27, blur: 0.9, angle: 4, ink: '#6b6b80' },
  }
  await mkdir(dir, { recursive: true })
  const manifest = []
  for (const [category, style] of Object.entries(styles)) {
    for (const [n, meds] of sets.entries()) {
      const lines = [
        'Example Clinic - Dr. A. Example',
        'Date: 12/01/2026',
        ...meds.map(([name, s, f, d]) => `Tab ${name} ${s} ${f}${d ? ` x ${d}` : ''}`),
      ]
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="1100">
        <rect width="100%" height="100%" fill="#fdfdf8"/>
        <g transform="rotate(${style.angle} 550 550)" font-family="${style.font}" font-size="${style.size}" fill="${style.ink}">
        ${lines.map((l, i) => `<text x="90" y="${170 + i * 130}">${l}</text>`).join('')}</g></svg>`
      let image = sharp(Buffer.from(svg))
      if (style.blur) image = image.blur(style.blur)
      const file = `${category}-${n + 1}.png`
      await image.png().toFile(path.join(dir, file))
      manifest.push({
        file,
        category,
        text: lines.join('\n'),
        medicines: meds.map(([name, strength, frequency, duration]) => ({
          name,
          strength,
          frequency,
          duration,
        })),
      })
    }
  }
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
}

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = row
  }
  return prev[b.length]
}
const flat = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim()
const errorRate = (truth, got, split) =>
  distance(split(flat(truth)), split(flat(got))) / Math.max(1, split(flat(truth)).length)

const tally = () => ({
  docs: 0,
  ms: 0,
  calls: 0,
  shown: 0,
  wrongShown: 0,
  text: [],
  ...Object.fromEntries(KEYS.map((k) => [k, [0, 0]])),
  nulls: [0, 0],
})

/** predicted: [{ name, strength, ... }] with null wherever the pipeline would not prefill. */
function score(into, truth, predicted) {
  for (const [i, medicine] of truth.medicines.entries()) {
    const match =
      predicted.find((p) => p.name && normalise(p.name).includes(normalise(medicine.name))) ??
      predicted[i] ??
      {}
    for (const key of KEYS) {
      const want = medicine[key]
      const got = match[key] ?? null
      // Fairness to the older pipeline: ignore a "Tab"/"Cap" prefix in names, and accept a
      // duration written inside the frequency (it has no duration field).
      const clean = (v) => normalise(v).replace(key === 'name' ? /^(tab|cap|syp)\.?\s+/ : /$^/, '')
      const joined =
        key === 'frequency' && medicine.duration ? `${want} x ${medicine.duration}` : null
      const right =
        want === null
          ? got === null
          : got !== null && (clean(got) === clean(want) || (joined && clean(got) === clean(joined)))
      if (want === null) {
        into.nulls[1]++
        if (right) into.nulls[0]++
      } else {
        into[key][1]++
        if (right) into[key][0]++
      }
      if (got !== null) {
        into.shown++
        if (!right) into.wrongShown++
      }
    }
  }
}

if (process.argv.includes('--synthetic')) await synthesise()
const config = loadConfig({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'silent' })
const { extractor } = createAiProviders(config, {})
const vision = createVisionProvider(config.ocr.vision)
const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'))
const results = {}
const bucket = (mode, category) => ((results[mode] ??= {})[category] ??= tally())
const trusted = (f) => (['agree', 'single'].includes(f.status) ? f.value : null)
const asValues = (medicines) =>
  medicines.map((m) => Object.fromEntries(KEYS.map((k) => [k, trusted(m.fields[k])])))

async function measure(mode, item, run) {
  const into = bucket(mode, item.category)
  const started = Date.now()
  try {
    const { medicines, calls, text } = await run()
    into.docs++
    into.calls += calls
    into.ms += Date.now() - started
    if (text) into.text.push(text)
    if (medicines) score(into, item, medicines)
  } catch (err) {
    console.error(`${mode} ${item.file}: ${err.code ?? err.message}`)
  }
}

for (const item of manifest) {
  const buffer = await readFile(path.join(dir, item.file))
  const mimeType = item.file.endsWith('.pdf')
    ? 'application/pdf'
    : item.file.endsWith('.png')
      ? 'image/png'
      : 'image/jpeg'
  const { pages } = await loadPages(buffer, mimeType)

  await measure('existing pipeline', item, async () => {
    const raw = await extractor.extract({ buffer, mimeType })
    const medicines = []
    for (const f of raw.fields) {
      if (f.key === 'medication') medicines.push({ name: f.value })
      else if (medicines.length && f.key === 'dose') medicines.at(-1).strength = f.value
      else if (medicines.length && f.key === 'frequency') medicines.at(-1).frequency = f.value
    }
    const source = raw.sourceLines.join('\n')
    return {
      medicines,
      calls: 1,
      text: [
        errorRate(item.text, source, (s) => [...s]),
        errorRate(item.text, source, (s) => s.split(' ')),
      ],
    }
  })

  let ocr = null
  if (vision.available) {
    await measure('vision only', item, async () => {
      const read = await Promise.all(pages.map(async (p) => vision.recognize(await enhance(p))))
      ocr = { name: vision.name, pages: read }
      const source = read.flatMap((p) => p.lines.map((l) => l.text)).join('\n')
      return {
        calls: pages.length,
        text: [
          errorRate(item.text, source, (s) => [...s]),
          errorRate(item.text, source, (s) => s.split(' ')),
        ],
      }
    })
  }

  let hybrid
  await measure('new reading', item, async () => {
    const transcription = await transcribe(extractor, pages)
    hybrid = reconcile(transcription, ocr)
    return { medicines: asValues(hybrid.medicines), calls: 1 }
  })
  if (hybrid) {
    await measure('new + region re-read', item, async () => {
      let calls = 1
      const medicines = []
      for (const medicine of hybrid.medicines) {
        if (!needsAnotherLook(medicine) || !medicine.box) {
          medicines.push(medicine)
          continue
        }
        const crop = await cropRegion(pages[medicine.page - 1], medicine.box)
        const second = crop && (await transcribe(extractor, [crop], { region: true }))
        calls++
        medicines.push(second ? mergeRegion(medicine, { transcription: second }) : medicine)
      }
      return { medicines: asValues(medicines), calls }
    })
  }
}

const pct = ([ok, n]) => (n ? `${ok}/${n}` : '-')
const mean = (list, i) =>
  list.length ? (list.reduce((s, t) => s + t[i], 0) / list.length).toFixed(3) : '-'
console.log(`Independent OCR: ${vision.available ? vision.name : 'not configured'}`)
for (const [mode, categories] of Object.entries(results)) {
  console.log(`\n== ${mode} ==`)
  for (const [category, t] of Object.entries(categories)) {
    console.log(
      `${category.padEnd(16)} docs=${t.docs} ` +
        KEYS.map((k) => `${k}=${pct(t[k])}`).join(' ') +
        ` blank-when-absent=${pct(t.nulls)} wrong-of-shown=${t.wrongShown}/${t.shown}` +
        ` CER=${mean(t.text, 0)} WER=${mean(t.text, 1)} avg=${Math.round(t.ms / (t.docs || 1))}ms calls/doc=${(t.calls / (t.docs || 1)).toFixed(1)}`,
    )
  }
}
