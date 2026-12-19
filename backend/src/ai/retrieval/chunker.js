import { createHash } from 'node:crypto'

const LINES_PER_CHUNK = 6

/** One summary chunk of the extracted values, then the transcribed text in small groups of lines. */
export function chunkDocument(doc) {
  const values = doc.fields
    .filter((f) => f.state !== 'rejected' && f.value !== null && f.value !== '')
    .map(
      (f) =>
        `${f.key}: ${f.value}${f.unit ? ` ${f.unit}` : ''}${f.reference ? ` (range ${f.reference})` : ''}`,
    )
  const head = [doc.title, doc.type, doc.facility, doc.date].filter(Boolean).join(' | ')
  const texts = [`${head}\n${values.join('\n')}`.trim()]
  for (let i = 0; i < doc.sourceText.length; i += LINES_PER_CHUNK) {
    const body = doc.sourceText
      .slice(i, i + LINES_PER_CHUNK)
      .join('\n')
      .trim()
    if (body) texts.push(`${head}\n${body}`)
  }
  return {
    hash: createHash('sha1').update(texts.join('\u0000')).digest('hex'),
    chunks: texts.map((content, n) => ({ id: `${doc._id}:${n}`, content })),
  }
}
