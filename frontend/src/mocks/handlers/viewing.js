import { db } from '@/mocks/fixtures'
import { documentsOf } from '@/mocks/fixtures/derive'
import { ApiError } from './ApiError'
import { register } from './router'
import { allShares, log, requireRole, statusOf } from './sharing.handlers'

/* Mock of backend/src/modules/sharing/session.service.js: same rules, same error codes. */
export const IDLE_MS = 15 * 60_000
export const MAX_MS = 60 * 60_000
const CODE_SHAPE = /^MV-[A-Z0-9]{4}-[A-Z0-9]{4}$/ // the real backend is stricter; seeded demo codes are looser
const iso = (ms) => new Date(ms).toISOString()

const present = (session, share) => {
  const idleAt = session.lastActiveAt + IDLE_MS
  return {
    id: session.id,
    shareId: session.shareId,
    patientName: share.patientName,
    status: session.status,
    method: session.method,
    createdAt: iso(session.createdAt),
    expiresAt: iso(session.expiresAt),
    idleExpiresAt: iso(Math.min(idleAt, session.expiresAt)),
    idleTimeoutSeconds: IDLE_MS / 1000,
    serverTime: iso(Date.now()),
    documentCount: session.documentIds.length,
  }
}

const end = (session, doctor, status, logType, reason) => {
  if (session.status !== 'active') return
  session.status = status
  session.endedAt = Date.now()
  if (logType) log(session.patientId, session.shareId, logType, doctor.name, { reason })
}

export function resolveSession(auth, token, { touch = true } = {}) {
  const doctor = requireRole(auth, 'doctor')
  const session = token ? db.viewSessions.find((s) => s.token === token) : null
  if (!session || session.doctorId !== doctor.id) {
    throw new ApiError(401, 'This viewing session is not valid.', 'SESSION_REQUIRED')
  }
  const share = allShares().find((s) => s.id === session.shareId)
  if (session.status === 'revoked')
    throw new ApiError(410, 'The patient has stopped sharing these records.', 'REVOKED')
  if (session.status !== 'active')
    throw new ApiError(410, 'This viewing session has ended.', 'SESSION_ENDED')
  const t = Date.now()
  if (!share || share.revokedAt) {
    end(session, doctor, 'revoked')
    throw new ApiError(410, 'The patient has stopped sharing these records.', 'REVOKED')
  }
  if (Date.parse(share.expiresAt) <= t) {
    end(session, doctor, 'expired', 'sessionExpired', 'SHARE_EXPIRED')
    throw new ApiError(410, 'This share has expired.', 'EXPIRED')
  }
  if (session.expiresAt <= t) {
    end(session, doctor, 'expired', 'sessionExpired', 'TIME_LIMIT')
    throw new ApiError(410, 'This viewing session has expired.', 'SESSION_EXPIRED')
  }
  if (t - session.lastActiveAt > IDLE_MS) {
    end(session, doctor, 'expired', 'sessionExpired', 'IDLE')
    throw new ApiError(410, 'This session ended after a period of inactivity.', 'SESSION_IDLE')
  }
  if (touch) session.lastActiveAt = t
  return { session, share, doctor }
}

/** What the router hands to the permission gate: the session, or the error explaining its absence. */
export function viewingFor(auth, token) {
  if (!token) return { session: null, error: null }
  try {
    return { session: resolveSession(auth, token).session, error: null }
  } catch (error) {
    return { session: null, error }
  }
}

register('POST', '/doctor/sessions', ({ auth, body }) => {
  const doctor = requireRole(auth, 'doctor')
  const code = String(body.code ?? '')
    .trim()
    .toUpperCase()
  if (!CODE_SHAPE.test(code))
    throw new ApiError(404, 'This is not a MediVault share code.', 'INVALID_CODE')
  const share = allShares().find((s) => s.code === code)
  if (!share) throw new ApiError(404, 'We could not find a share with that code.', 'INVALID_CODE')

  const method = body.method === 'qr' ? 'qr' : 'code'
  log(share.patientId, share.id, method === 'qr' ? 'qrScanned' : 'codeEntered', doctor.name)
  const status = statusOf(share)
  if (status !== 'active') {
    const reason = status.toUpperCase()
    log(share.patientId, share.id, 'accessFailed', doctor.name, { reason })
    throw new ApiError(
      410,
      status === 'revoked'
        ? 'The patient has stopped sharing these records.'
        : 'This share has expired.',
      reason,
    )
  }
  const documentIds = documentsOf(share.patientId)
    .filter((d) => share.documentIds.includes(d.id) && !['processing', 'failed'].includes(d.status))
    .map((d) => d.id)
  if (documentIds.length === 0) {
    log(share.patientId, share.id, 'accessFailed', doctor.name, { reason: 'NO_DOCUMENTS' })
    throw new ApiError(410, 'None of the shared documents are available any more.', 'NO_DOCUMENTS')
  }

  const grants = (db.grantsByDoctor[doctor.id] ??= [])
  if (!grants.includes(share.id)) {
    grants.push(share.id)
    log(share.patientId, share.id, 'redeemed', doctor.name)
  }
  for (const earlier of db.viewSessions) {
    if (earlier.doctorId === doctor.id && earlier.shareId === share.id)
      end(earlier, doctor, 'replaced')
  }
  const t = Date.now()
  const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const session = {
    id: `ses_${Math.random().toString(36).slice(2, 9)}`,
    token,
    doctorId: doctor.id,
    patientId: share.patientId,
    shareId: share.id,
    documentIds,
    status: 'active',
    method,
    createdAt: t,
    lastActiveAt: t,
    expiresAt: Math.min(Date.parse(share.expiresAt), t + MAX_MS),
  }
  db.viewSessions.push(session)
  log(share.patientId, share.id, 'accessGranted', doctor.name)
  return { token, session: present(session, share) }
})

const same = (session, id) => {
  if (session.id !== id) throw new ApiError(403, 'This is not your session.', 'SESSION_REQUIRED')
}

register('GET', '/doctor/sessions/:sessionId', ({ auth, params, token }) => {
  const { session, share } = resolveSession(auth, token, { touch: false })
  same(session, params.sessionId)
  return present(session, share)
})

register('POST', '/doctor/sessions/:sessionId/activity', ({ auth, params, token }) => {
  const { session, share } = resolveSession(auth, token)
  same(session, params.sessionId)
  return present(session, share)
})

register('POST', '/doctor/sessions/:sessionId/close', ({ auth, params, token }) => {
  const doctor = requireRole(auth, 'doctor')
  const session = token ? db.viewSessions.find((s) => s.token === token) : null
  if (!session || session.doctorId !== doctor.id || session.id !== params.sessionId) {
    throw new ApiError(401, 'This viewing session is not valid.', 'SESSION_REQUIRED')
  }
  end(session, doctor, 'closed', 'sessionClosed')
  return { id: session.id, status: session.status }
})
