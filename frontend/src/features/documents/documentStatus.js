/**
 * What the patient sees: processing, ready to review, confirmed or failed.
 * Works on a list item (pendingCount) or a full document (fields).
 * A document is "ready to review" while any value MedPass found is not yet confirmed.
 */
export function displayStatus(doc) {
  if (doc.status === 'processing' || doc.status === 'failed') return doc.status
  const pending =
    doc.pendingCount ??
    doc.fields?.filter((f) => f.state === 'extracted' && f.value !== null).length ??
    0
  // A scanned prescription has no values until it is reviewed, so its status decides.
  return pending > 0 || doc.status === 'needsReview' ? 'ready' : 'confirmed'
}

export const formatFileSize = (bytes, lang) => {
  if (!Number.isFinite(bytes)) return null
  const kb = bytes / 1024
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 })
  return kb >= 1024 ? `${nf.format(kb / 1024)} MB` : `${nf.format(Math.max(1, Math.round(kb)))} KB`
}
