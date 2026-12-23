import sharp from 'sharp'

/*
 * Cheap image-quality heuristics that decide which photo tips to show. They describe the picture,
 * not how accurately its medical content will be read.
 */
export async function assessQuality(buffer, { mimeType, bytes = buffer.length } = {}) {
  const meta = await sharp(buffer).metadata()
  const { data, info } = await sharp(buffer)
    .flatten({ background: '#fff' })
    .grayscale()
    .resize({ width: 1000, height: 1000, fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width: w, height: h } = info

  // Ink usually covers very little of a page, so contrast is the spread between the darkest and
  // lightest half percent, not the standard deviation.
  const histogram = new Array(256).fill(0)
  let sum = 0
  for (const v of data) {
    histogram[v]++
    sum += v
  }
  const percentile = (share) => {
    let seen = 0
    for (let v = 0; v < 256; v++) {
      seen += histogram[v]
      if (seen >= data.length * share) return v
    }
    return 255
  }
  const mean = sum / data.length
  const contrast = percentile(0.995) - percentile(0.005)

  // Variance of the Laplacian: low when edges are soft (out of focus or camera shake).
  let lap = 0
  let lapSq = 0
  let n = 0
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const v = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w]
      lap += v
      lapSq += v * v
      n++
    }
  }
  const sharpness = n ? lapSq / n - (lap / n) ** 2 : 0

  // Paper brightness per block (90th percentile). Big differences mean shadow or uneven light.
  const paper = []
  for (let by = 0; by < 4; by++) {
    for (let bx = 0; bx < 4; bx++) {
      const block = []
      for (let y = Math.floor((by * h) / 4); y < Math.floor(((by + 1) * h) / 4); y += 3) {
        for (let x = Math.floor((bx * w) / 4); x < Math.floor(((bx + 1) * w) / 4); x += 3) {
          block.push(data[y * w + x])
        }
      }
      block.sort((a, b) => a - b)
      paper.push(block[Math.floor(block.length * 0.9)] ?? 255)
    }
  }
  const unevenness = Math.max(...paper) - Math.min(...paper)

  // Dark strokes running into the frame suggest part of the page was cut off.
  const dark = Math.max(40, mean - 70)
  let edge = 0
  let edgeDark = 0
  for (let x = 0; x < w; x++) {
    for (const y of [1, h - 2]) {
      edge++
      if (data[y * w + x] < dark) edgeDark++
    }
  }
  for (let y = 0; y < h; y++) {
    for (const x of [1, w - 2]) {
      edge++
      if (data[y * w + x] < dark) edgeDark++
    }
  }

  const issues = []
  if (Math.min(meta.width, meta.height) < 800) issues.push('lowResolution')
  if (sharpness < 60) issues.push('blurry')
  if (mean < 80) issues.push('dark')
  if (mean > 238 && contrast < 60) issues.push('overexposed')
  if (contrast < 80) issues.push('lowContrast')
  if (unevenness > 70) issues.push('shadow')
  if (edgeDark / edge > 0.04 && edgeDark / edge < 0.6) issues.push('cropped')
  if (mimeType === 'image/jpeg' && bytes / (meta.width * meta.height) < 0.06) {
    issues.push('compressed')
  }
  if (meta.width > meta.height * 1.3) issues.push('checkRotation')

  return {
    width: meta.width,
    height: meta.height,
    issues,
    measures: {
      brightness: Math.round(mean),
      contrast,
      sharpness: Math.round(sharpness),
      unevenness,
    },
  }
}
