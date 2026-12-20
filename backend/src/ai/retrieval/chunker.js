import { createHash } from 'node:crypto'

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
    .filter((f) => f.state !== 'rejected' && f.value !== null && f.value !== '')
    .map((f) => {
      const unit = f.unit ? ` ${f.unit}` : ''
      const ref = f.reference ? ` (range ${f.reference})` : ''
      const status = ` [${stateLabel(f.state)}]`
      const line = f.line >= 0 ? ` [Line ${f.line + 1}]` : ''
      return `${f.key}: ${f.value}${unit}${ref}${status}${line}`
    })
  const head = [doc.title, doc.type, doc.facility, doc.date].filter(Boolean).join(' | ')
  const texts = [`${head}\n${values.join('\n')}`.trim()]
  for (let i = 0; i < doc.sourceText.length; i += LINES_PER_CHUNK) {
    const slice = doc.sourceText.slice(i, i + LINES_PER_CHUNK)
    const body = slice.join('\n').trim()
    if (body) {
      const startLine = i + 1
      const endLine = i + slice.length
      texts.push(`${head} [Lines ${startLine}-${endLine}]\n${body}`)
    }
  }
  return {
    hash: createHash('sha1').update(texts.join('\u0000')).digest('hex'),
    chunks: texts.map((content, n) => ({ id: `${doc._id}:${n}`, content })),
  }
}
