const CODE = /MV-[A-Z0-9]{4}-[A-Z0-9]{4}/i

/**
 * Pulls a MediVault share code out of whatever a scan or paste produced: the bare code or the
 * patient's link. Nothing else in the text is ever opened or followed.
 */
export function parseShareCode(text) {
  const raw = String(text ?? '').trim()
  if (!raw || raw.length > 500) return null
  let candidate = raw
  try {
    const fromLink = new URL(raw).searchParams.get('code')
    if (fromLink) candidate = fromLink
  } catch {
    /* not a link: treat it as the code itself */
  }
  const match = CODE.exec(candidate)
  return match ? match[0].toUpperCase() : null
}
