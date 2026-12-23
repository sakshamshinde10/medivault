/*
 * Handwriting OCR behind a small provider interface, so another engine (TrOCR, Azure ...) can be
 * added by returning the same shape:
 *   recognize(imageBuffer) -> { lines: [{ text, box: [x, y, w, h], confidence }] }
 * Boxes are fractions of the page. Errors carry a short reason: credentials, quota, timeout, error.
 */
export class OcrError extends Error {
  constructor(reason) {
    super(reason)
    this.name = 'OcrError'
    this.reason = reason
  }
}

const reasonOf = (err) =>
  ({ 4: 'timeout', 7: 'credentials', 8: 'quota', 16: 'credentials' })[err?.code] ?? 'error'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const boxOf = (vertices, width, height) => {
  const xs = vertices.map((v) => (v.x ?? 0) / width)
  const ys = vertices.map((v) => (v.y ?? 0) / height)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
export const unionBox = (boxes) => {
  if (!boxes.length) return null
  const x1 = Math.min(...boxes.map((b) => b[0]))
  const y1 = Math.min(...boxes.map((b) => b[1]))
  return [x1, y1, Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]
}
const round = (n) => Math.round(n * 10_000) / 10_000
const asXywh = ([x1, y1, x2, y2]) => [x1, y1, x2 - x1, y2 - y1].map(round)

/** Vision's page > block > paragraph > word > symbol tree, flattened into text lines. */
export function linesFromAnnotation(annotation) {
  const lines = []
  for (const page of annotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const paragraph of block.paragraphs ?? []) {
        let words = []
        let text = ''
        const flush = () => {
          if (!text.trim()) return
          const box = unionBox(words.map((w) => w.box))
          const scored = words.filter((w) => w.confidence != null)
          lines.push({
            text: text.trim(),
            box: box && asXywh(box),
            confidence: scored.length ? Math.min(...scored.map((w) => w.confidence)) : null,
          })
          words = []
          text = ''
        }
        for (const word of paragraph.words ?? []) {
          let lineEnds = false
          for (const symbol of word.symbols ?? []) {
            text += symbol.text ?? ''
            const brk = symbol.property?.detectedBreak?.type
            if (brk === 'SPACE' || brk === 'SURE_SPACE') text += ' '
            if (brk === 'EOL_SURE_SPACE' || brk === 'LINE_BREAK') lineEnds = true
          }
          words.push({
            box: boxOf(word.boundingBox?.vertices ?? [], page.width || 1, page.height || 1),
            confidence: word.confidence ?? null,
          })
          if (lineEnds) flush()
        }
        flush()
      }
    }
  }
  return lines
}

export function createVisionProvider(settings, { client } = {}) {
  const configured =
    client || (settings.enabled && (settings.credentials || settings.credentialsFile))
  if (!configured) {
    return { name: 'google-vision', available: false, reason: 'notConfigured' }
  }
  let ready = client ? Promise.resolve(client) : null
  const getClient = () => {
    ready ??= import('@google-cloud/vision').then(({ default: vision }) => {
      let credentials
      if (settings.credentials) {
        const raw = settings.credentials.trim()
        credentials = JSON.parse(
          raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'),
        )
      }
      return new vision.ImageAnnotatorClient({
        ...(credentials ? { credentials } : { keyFilename: settings.credentialsFile }),
        ...(settings.project ? { projectId: settings.project } : {}),
      })
    })
    return ready
  }
  return {
    name: 'google-vision',
    available: true,
    async recognize(buffer) {
      let vision
      try {
        vision = await getClient()
      } catch {
        throw new OcrError('credentials')
      }
      for (let attempt = 0; ; attempt++) {
        try {
          const [response] = await vision.documentTextDetection(
            { image: { content: buffer } },
            { timeout: settings.timeoutMs },
          )
          if (response.error?.message) throw Object.assign(new Error(), response.error)
          return { lines: linesFromAnnotation(response.fullTextAnnotation) }
        } catch (err) {
          if ([4, 8, 14].includes(err.code) && attempt < 2) {
            await sleep(500 * 2 ** attempt)
            continue
          }
          throw new OcrError(reasonOf(err))
        }
      }
    },
  }
}
