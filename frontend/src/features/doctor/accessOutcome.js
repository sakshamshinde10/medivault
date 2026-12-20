/** The five access outcomes besides "valid": expired, revoked, denied and invalid. */
export function accessOutcome(error) {
  const code = error?.data?.code
  if (code?.startsWith('SESSION_')) return 'SESSION'
  if (code === 'REVOKED' || code === 'EXPIRED') return code
  if (code === 'NOT_FOUND' || code === 'FORBIDDEN' || code === 'UNAUTHORIZED') return 'DENIED'
  return null
}
