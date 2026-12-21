import { createHash } from 'node:crypto'
import { safeSourceText } from '../extraction/sourceSafety.js'

const LINES_PER_CHUNK = 6

const stateLabel = (state) => {
  if (state === 'confirmed') return 'patient-confirmed'
  if (state === 'edited') return 'patient-edited'
  return 'AI-extracted'
}

/**
 * Splits a document into searchable chunks: one structured values summary plus small line groups
 * of the original transcription. Includes document metadata and line ranges so citations stay
 * traceable without changing the Supabase table schema.
 */
export function chunkDocument(doc) {
  const values = doc.fields
    .filter((f) => f.state !== 'rejected' && f.value !== null && safeSourceText(f.value))
    .map((f) => {
      const unit = f.unit ? ` ${f.unit}` : ''
      const ref = f.reference ? ` (range ${f.reference})` : ''
      const status = ` [${stateLabel(f.state)}]`
      const line = f.line >= 0 ? ` [Line ${f.line + 1}]` : ''
      return `${f.key}: ${f.value}${unit}${ref}${status}${line}`
    })
  const head = [doc.title, doc.type, doc.facility, doc.date]
    .map(safeSourceText)
    .filter(Boolean)
    .join(' | ')
  const texts = [{ content: `${head}\n${values.join('\n')}`.trim() }]
  const sourceText = doc.medicalRelevance ? doc.sourceText.map(safeSourceText) : []
  for (let i = 0; i < sourceText.length; i += LINES_PER_CHUNK) {
    const slice = sourceText.slice(i, i + LINES_PER_CHUNK)
    const body = slice.join('\n').trim()
    if (body) {
      const startLine = i + 1
      const endLine = i + slice.length
      const pages = doc.sourcePages?.slice(i, i + slice.length) ?? []
      const page =
        pages[0] && pages.length === slice.length && pages.every((p) => p === pages[0])
          ? pages[0]
          : null
      texts.push({
        content: `${head} [Lines ${startLine}-${endLine}]\n${body}`,
        page,
        lineRange: `Lines ${startLine}-${endLine}`,
      })
    }
  }
  return {
    hash: createHash('sha1')
      .update(texts.map((t) => t.content).join('\u0000'))
      .digest('hex'),
    chunks: texts.map((chunk, n) => ({ id: `${doc._id}:${n}`, ...chunk })),
  }
}
