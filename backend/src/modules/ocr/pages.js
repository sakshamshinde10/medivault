import sharp from 'sharp'
import { ProcessingError } from '../../lib/processingError.js'

const MAX_PIXELS = 40_000_000
const MAX_SIDE = 3000
const image = (buffer) => sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
const toJpeg = (pipeline) => pipeline.jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toBuffer()

/** Upright page image (EXIF, then the patient's own rotation). The stored original is untouched. */
export async function orient(buffer, rotation = 0) {
  try {
    let out = await image(buffer)
      .rotate()
      .flatten({ background: '#fff' })
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer()
    if (rotation) out = await sharp(out).rotate(rotation).png().toBuffer()
    return toJpeg(sharp(out))
  } catch {
    throw new ProcessingError('UNREADABLE', 'image could not be decoded')
  }
}

/*
 * A gentle variant for handwriting OCR: grey, contrast stretched, lightly sharpened. No
 * thresholding or median filtering: both can erase faint strokes and decimal points.
 */
export const enhance = (buffer) =>
  toJpeg(sharp(buffer).grayscale().normalise().sharpen({ sigma: 0.8 }))

/** Cuts a normalised [x, y, w, h] region with some context around it, enlarged and enhanced. */
export async function cropRegion(buffer, [x, y, w, h], padding = 0.04) {
  const { width, height } = await sharp(buffer).metadata()
  const left = Math.max(0, Math.floor((x - padding) * width))
  const top = Math.max(0, Math.floor((y - padding / 2) * height))
  const right = Math.min(width, Math.ceil((x + w + padding) * width))
  const bottom = Math.min(height, Math.ceil((y + h + padding / 2) * height))
  if (right - left < 8 || bottom - top < 8) return null
  const cut = await sharp(buffer)
    .extract({ left, top, width: right - left, height: bottom - top })
    .resize({ width: Math.min(2000, (right - left) * 3) })
    .png()
    .toBuffer()
  return enhance(cut)
}

let pdfReady
async function pdfTools() {
  const unpdf = await import('unpdf')
  pdfReady ??= unpdf.definePDFJSModule(() => import('pdfjs-dist/legacy/build/pdf.mjs'))
  await pdfReady
  return unpdf
}

/**
 * File -> page images, plus the embedded text of a digitally generated PDF when it has one.
 * Everything stays in memory: no temporary files are written.
 */
export async function loadPages(buffer, mimeType, { rotation = 0, maxPages = 5 } = {}) {
  if (mimeType !== 'application/pdf') {
    return { pages: [await orient(buffer, rotation)], digitalText: null }
  }
  const unpdf = await pdfTools()
  let pdf
  try {
    pdf = await unpdf.getDocumentProxy(new Uint8Array(buffer))
  } catch {
    throw new ProcessingError('UNREADABLE', 'pdf could not be opened')
  }
  if (pdf.numPages > maxPages) throw new ProcessingError('PAGE_LIMIT', `${pdf.numPages} pages`)
  const { text } = await unpdf.extractText(pdf, { mergePages: false })
  const digital = text.every((t) => t.replace(/\s/g, '').length > 40)
  const pages = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const png = await unpdf.renderPageAsImage(pdf, n, {
      canvasImport: () => import('@napi-rs/canvas'),
      scale: 2,
    })
    pages.push(await orient(Buffer.from(png), rotation))
  }
  return { pages, digitalText: digital ? text : null }
}
