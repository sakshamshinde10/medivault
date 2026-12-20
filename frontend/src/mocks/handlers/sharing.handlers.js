import { db } from '@/mocks/fixtures'
import { conflictsOf, documentsOf } from '@/mocks/fixtures/derive'
import { ApiError } from './ApiError'
import { audit } from './audit'
import { register } from './router'
import { gate } from './viewingContext'

const HOUR = 3_600_000
export const MAX_SHARE_HOURS = 24 * 30

export const requireRole = (auth, role) => {
  if (!auth.user?.id) throw new ApiError(401, 'Sign in to continue.', 'UNAUTHENTICATED')
  if (auth.user.role !== role)
    throw new ApiError(403, 'This is not available to your account.', 'FORBIDDEN')
  return auth.user
}

export const statusOf = (share) =>
  share.revokedAt ? 'revoked' : Date.parse(share.expiresAt) <= Date.now() ? 'expired' : 'active'

export const allShares = () =>
  Object.entries(db.sharesByPatient).flatMap(([patientId, list]) =>
    list.map((share) => ({ ...share, patientId })),
  )

export const log = (patientId, shareId, type, actor, extra = {}) => {
  const list = (db.accessLogByPatient[patientId] ??= [])
  list.push({
    id: `lg_${Math.random().toString(36).slice(2, 9)}`,
    shareId,
    type,
    actor,
    at: new Date().toISOString(),
    ...extra,
  })
}

const makeCode = () => {
  const chunk = () =>
    Array.from(
      { length: 4 },
      () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)],
    ).join('')
  return `MV-${chunk()}-${chunk()}`
}

const present = (share, patientId) => ({
  id: share.id,
  code: share.code,
  status: statusOf(share),
  createdAt: share.createdAt,
  expiresAt: share.expiresAt,
  revokedAt: share.revokedAt,
  includeTimeline: share.includeTimeline,
  includeProfile: Boolean(share.includeProfile),
  purpose: share.purpose ?? '',
  documents: share.documentIds.map((id) => {
    const d = documentsOf(patientId).find((x) => x.id === id)
    return { id, title: d?.title ?? '', date: d?.date ?? null }
  }),
  viewers: [
    ...new Set(
      (db.accessLogByPatient[patientId] ?? [])
        .filter((e) => e.shareId === share.id && e.type === 'redeemed')
        .map((e) => e.actor),
    ),
  ],
})

// ---- Patient ---------------------------------------------------------------------------------

register('GET', '/shares', ({ auth }) => {
  const user = requireRole(auth, 'patient')
  return (db.sharesByPatient[user.id] ?? [])
    .map((s) => present(s, user.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
})

register('POST', '/shares', ({ auth, body }) => {
  const user = requireRole(auth, 'patient')
  const documents = documentsOf(user.id)
  const ids = (body.documentIds ?? []).filter((id) => documents.some((d) => d.id === id))
  if (ids.length === 0) throw new ApiError(422, 'Choose at least one document.', 'VALIDATION')
  const hours = Number(body.expiresInHours)
  if (!Number.isFinite(hours) || hours < 1 || hours > MAX_SHARE_HOURS) {
    throw new ApiError(422, 'Choose a time between 1 hour and 30 days.', 'VALIDATION')
  }
  const now = Date.now()
  const share = {
    id: `shr_${Math.random().toString(36).slice(2, 9)}`,
    code: makeCode(),
    patientName: user.name,
    documentIds: ids,
    includeTimeline: Boolean(body.includeTimeline),
    includeProfile: Boolean(body.includeProfile),
    purpose: String(body.purpose ?? '')
      .trim()
      .slice(0, 120),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + hours * HOUR).toISOString(),
    revokedAt: null,
  }
  ;(db.sharesByPatient[user.id] ??= []).push(share)
  log(user.id, share.id, 'created', 'patient')
  return present(share, user.id)
})

register('POST', '/shares/:shareId/revoke', ({ auth, params }) => {
  const user = requireRole(auth, 'patient')
  const share = (db.sharesByPatient[user.id] ?? []).find((s) => s.id === params.shareId)
  if (!share) throw new ApiError(404, 'Share not found.', 'NOT_FOUND')
  if (statusOf(share) === 'active') {
    share.revokedAt = new Date().toISOString()
    log(user.id, share.id, 'revoked', 'patient')
    for (const session of db.viewSessions) {
      if (session.shareId === share.id && session.status === 'active') {
        session.status = 'revoked'
        session.endedAt = Date.now()
      }
    }
  }
  return present(share, user.id)
})

register('GET', '/access-log', ({ auth }) => {
  const user = requireRole(auth, 'patient')
  const shares = db.sharesByPatient[user.id] ?? []
  return (db.accessLogByPatient[user.id] ?? [])
    .map((e) => ({ ...e, shareCode: shares.find((s) => s.id === e.shareId)?.code ?? null }))
    .sort((a, b) => b.at.localeCompare(a.at))
})

// ---- Doctor ----------------------------------------------------------------------------------

export const grantedShare = (doctor, shareId) => {
  const share = allShares().find((s) => s.id === shareId)
  if (!share || !(db.grantsByDoctor[doctor.id] ?? []).includes(shareId)) {
    throw new ApiError(404, 'This record was not shared with you.', 'NOT_FOUND')
  }
  return share
}

export const requireActive = (share) => {
  const status = statusOf(share)
  if (status === 'revoked')
    throw new ApiError(410, 'The patient has stopped sharing these records.', 'REVOKED')
  if (status === 'expired') throw new ApiError(410, 'This share has expired.', 'EXPIRED')
}

register('GET', '/doctor/shares', ({ auth }) => {
  const doctor = requireRole(auth, 'doctor')
  return allShares()
    .filter((s) => (db.grantsByDoctor[doctor.id] ?? []).includes(s.id))
    .map((s) => ({
      id: s.id,
      patientName: s.patientName,
      status: statusOf(s),
      expiresAt: s.expiresAt,
      revokedAt: s.revokedAt,
      documentCount: s.documentIds.length,
    }))
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))
})

register('POST', '/doctor/redeem', ({ auth, body }) => {
  const doctor = requireRole(auth, 'doctor')
  const code = String(body.code ?? '')
    .trim()
    .toUpperCase()
  const share = allShares().find((s) => s.code === code)
  if (!share) throw new ApiError(404, 'We could not find a share with that code.', 'INVALID_CODE')
  requireActive(share)
  const grants = (db.grantsByDoctor[doctor.id] ??= [])
  if (!grants.includes(share.id)) {
    grants.push(share.id)
    log(share.patientId, share.id, 'redeemed', doctor.name)
  }
  return { shareId: share.id }
})

register('GET', '/doctor/shares/:shareId', ({ auth, params }) => {
  const doctor = requireRole(auth, 'doctor')
  const share = grantedShare(doctor, params.shareId)
  requireActive(share)
  const session = gate(share)
  log(share.patientId, share.id, 'opened', doctor.name)
  audit(doctor.id, share, 'recordOpened')
  const documents = documentsOf(share.patientId).filter(
    (d) => share.documentIds.includes(d.id) && session.documentIds.includes(d.id),
  )
  const conflicts = conflictsOf(share.patientId).filter(
    (c) =>
      c.status === 'open' && c.sides.some((side) => share.documentIds.includes(side.documentId)),
  )
  return {
    id: share.id,
    patientName: share.patientName,
    expiresAt: share.expiresAt,
    includeTimeline: share.includeTimeline,
    includeProfile: Boolean(share.includeProfile),
    purpose: share.purpose ?? '',
    documents: documents.map(({ id, type, title, facility, date, status }) => ({
      id,
      type,
      title,
      facility,
      date,
      status,
    })),
    flags: share.includeTimeline
      ? {
          conflicts: conflicts.map((c) => ({ id: c.id, subject: c.subject, sides: c.sides })),
          gaps: db.flagsByPatient[share.patientId]?.gaps ?? [],
        }
      : null,
  }
})

register('GET', '/doctor/shares/:shareId/documents/:documentId', ({ auth, params }) => {
  const doctor = requireRole(auth, 'doctor')
  const share = grantedShare(doctor, params.shareId)
  requireActive(share)
  const session = gate(share)
  if (
    !share.documentIds.includes(params.documentId) ||
    !session.documentIds.includes(params.documentId)
  ) {
    throw new ApiError(403, 'This document is not part of the share.', 'FORBIDDEN')
  }
  const doc = documentsOf(share.patientId).find((d) => d.id === params.documentId)
  if (!doc) throw new ApiError(404, 'Document not found.', 'NOT_FOUND')
  log(share.patientId, share.id, 'viewedDocument', doctor.name, { documentTitle: doc.title })
  audit(doctor.id, share, 'documentAccessed', { label: doc.title, refId: doc.id })
  return {
    id: doc.id,
    type: doc.type,
    title: doc.title,
    facility: doc.facility,
    date: doc.date,
    status: doc.status,
    sourceText: doc.sourceText,
    fields: doc.fields
      .filter((f) => f.state !== 'rejected')
      .map(({ id, key, value, original, unit, reference, confidence, state, line }) => ({
        id,
        key,
        value,
        original,
        unit,
        reference,
        confidence,
        state,
        line,
      })),
  }
})
