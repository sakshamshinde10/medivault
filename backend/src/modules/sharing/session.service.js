import { randomBytes } from 'node:crypto'
import { AppError, forbidden, gone, notFound, unauthorized } from '../../lib/errors.js'
import { hashToken } from '../../lib/tokens.js'
import { MedicalDocument } from '../documents/document.model.js'
import { readable } from '../health/derive.js'
import { Share, statusOf } from './share.model.js'
import { manualCodeStatus, RECOVERY_MS } from './share.service.js'
import { ViewSession } from './session.model.js'
import mongoose from 'mongoose'

const SESSION_MS = 15 * 60_000
const CODE_SHAPE = /^MV-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/
const iso = (d) => d.toISOString()

/**
 * Viewing sessions: the only way a doctor reads a patient's shared records. The patient's share
 * stays the source of truth: every request re-checks it, so revoking or expiring the share ends
 * the session on the very next call.
 */
export function createSessionService({ now = () => new Date(), shares, storage }) {
  const present = (session, share) => {
    // Cap sessions issued by older deployments as well.
    const deadline = Math.min(+session.expiresAt, +share.expiresAt, +session.createdAt + SESSION_MS)
    return {
      id: session._id,
      shareId: session.shareId,
      patientName: share.patientName,
      status: session.status,
      method: session.method,
      createdAt: iso(session.createdAt),
      expiresAt: iso(new Date(deadline)),
      serverTime: iso(now()),
      documentCount: session.documentIds.length,
    }
  }

  async function end(session, status, logType, reason) {
    if (session.status !== 'active') return
    const endedAt = now()
    const result = await ViewSession.updateOne(
      { _id: session._id, status: 'active' },
      { status, endedAt },
    )
    if (result.modifiedCount) {
      session.status = status
      session.endedAt = endedAt
    } else {
      session.status = (await ViewSession.findById(session._id))?.status ?? 'closed'
      return
    }
    if (logType) {
      const doctor = await shares.doctorOf(session.doctorId)
      await shares.log(session.patientId, session.shareId, logType, doctor.name, {
        reason,
        doctorId: doctor.id,
      })
    }
  }

  async function open(doctorId, rawCode, authVersion) {
    const doctor = await shares.doctorOf(doctorId)
    const code = String(rawCode).trim().toUpperCase()
    if (!CODE_SHAPE.test(code)) {
      throw notFound('This is not a MedPass share code.', 'INVALID_CODE')
    }
    const share = await shares.findByCode(code)
    if (!share) throw notFound('We could not find a share with that code.', 'INVALID_CODE')

    return issue(doctor, share, 'code', authVersion)
  }

  async function openQr(doctorId, patientId, shareId, authVersion) {
    const doctor = await shares.doctorOf(doctorId)
    const share = await Share.findOne({ _id: shareId, patientId, qrDoctorId: doctorId })
    if (!share) throw notFound('Sharing request not found.')
    return issue(doctor, share, 'qr', authVersion)
  }

  async function issue(doctor, share, method, authVersion) {
    const doctorId = doctor.id
    await shares.log(
      share.patientId,
      share._id,
      method === 'qr' ? 'qrScanned' : 'codeEntered',
      doctor.name,
    )
    const status = statusOf(share, now())
    if (status !== 'active') {
      const reason = status.toUpperCase()
      await shares.log(share.patientId, share._id, 'accessFailed', doctor.name, { reason })
      throw gone(
        status === 'revoked'
          ? 'The patient has stopped sharing these records.'
          : 'This share has expired.',
        reason,
      )
    }

    // Re-check that every shared document still exists and is readable for this patient.
    const docs = readable(
      await MedicalDocument.find({
        patientId: share.patientId,
        _id: mongoose.trusted({ $in: share.documentIds }),
      }),
    )
    const documentIds = docs.map((d) => d._id)
    if (documentIds.length === 0) {
      await shares.log(share.patientId, share._id, 'accessFailed', doctor.name, {
        reason: 'NO_DOCUMENTS',
      })
      throw gone('None of the shared documents are available any more.', 'NO_DOCUMENTS')
    }

    if (method === 'code') return issueManual(doctor, share, documentIds, authVersion)

    await shares.grant(doctor, share)
    // One live session per doctor and record: opening again replaces the earlier one.
    const earlier = await ViewSession.find({ doctorId, shareId: share._id, status: 'active' })
    for (const e of earlier) await end(e, 'replaced')

    const token = randomBytes(32).toString('base64url')
    const t = now()
    const session = await ViewSession.create({
      doctorId,
      doctorAuthVersion: authVersion,
      patientId: share.patientId,
      shareId: share._id,
      documentIds,
      tokenHash: hashToken(token),
      method: method === 'qr' ? 'qr' : 'code',
      createdAt: t,
      lastActiveAt: t,
      expiresAt: new Date(Math.min(share.expiresAt.getTime(), t.getTime() + SESSION_MS)),
    })
    await shares.log(share.patientId, share._id, 'accessGranted', doctor.name)
    return { token, session: present(session, share) }
  }

  async function issueManual(doctor, share, documentIds, authVersion) {
    const first = !share.firstRedeemedAt
    const t = now()
    const state = manualCodeStatus(share, t)
    if (state === 'revoked' || state === 'expired' || state === 'consumed') {
      const reason = state === 'consumed' ? 'CODE_USED' : state.toUpperCase()
      await shares.log(share.patientId, share._id, 'accessFailed', doctor.name, {
        reason,
        doctorId: doctor.id,
      })
      throw gone('This sharing code is no longer available.', reason)
    }
    if (!first && share.originalDoctorId !== doctor.id) {
      await shares.log(share.patientId, share._id, 'accessFailed', doctor.name, {
        reason: 'WRONG_DOCTOR',
        doctorId: doctor.id,
      })
      throw notFound('We could not find a share with that code.', 'INVALID_CODE')
    }
    await shares.protectLegacyCode(share)
    const deadline = first
      ? new Date(Math.min(+share.expiresAt, +t + SESSION_MS))
      : share.originalSessionExpiresAt
    const token = randomBytes(32).toString('base64url')
    // The candidate grants no access until the share points to it. This works on standalone
    // MongoDB and makes the share update the single atomic authorization change.
    const session = await ViewSession.create({
      doctorId: doctor.id,
      doctorAuthVersion: authVersion,
      patientId: share.patientId,
      shareId: share._id,
      documentIds,
      tokenHash: hashToken(token),
      method: 'code',
      managedCode: true,
      createdAt: t,
      lastActiveAt: t,
      expiresAt: deadline,
    })
    const live = mongoose.trusted({ $gt: now() })
    const condition = first
      ? { firstRedeemedAt: null, 'grants.0': mongoose.trusted({ $exists: false }) }
      : {
          originalDoctorId: doctor.id,
          reactivatedAt: share.reactivatedAt,
          recoveredAt: null,
          recoveryExpiresAt: live,
          originalSessionExpiresAt: live,
          currentSessionId: share.currentSessionId,
        }
    const set = first
      ? {
          firstRedeemedAt: t,
          originalDoctorId: doctor.id,
          recoveryExpiresAt: new Date(+t + RECOVERY_MS),
          originalSessionExpiresAt: deadline,
          grants: [{ doctorId: doctor.id, doctorName: doctor.name, at: t }],
        }
      : { recoveredAt: t }
    const claimed = await Share.findOneAndUpdate(
      { _id: share._id, qrDoctorId: null, revokedAt: null, expiresAt: live, ...condition },
      { ...set, currentSessionId: session._id },
      { returnDocument: 'after' },
    )
    if (!claimed) {
      await ViewSession.deleteOne({ _id: session._id })
      const current = await Share.findById(share._id)
      if (current) shares.requireActive(current)
      await shares.log(share.patientId, share._id, 'accessFailed', doctor.name, {
        reason: 'CODE_USED',
        doctorId: doctor.id,
      })
      throw gone('This sharing code is no longer available.', 'CODE_USED')
    }
    // The previous credential became invalid in the same update that activated this one.
    const events = [first ? 'redeemed' : 'reactivatedCodeRedeemed', 'codeConsumed', 'accessGranted']
    if (share.currentSessionId) {
      const previous = await ViewSession.updateOne(
        { _id: share.currentSessionId, status: 'active' },
        { status: 'replaced', endedAt: t },
      )
      if (previous.modifiedCount) events.unshift('sessionClosed')
    }
    for (const type of events) {
      await shares.log(share.patientId, share._id, type, doctor.name, {
        at: t,
        doctorId: doctor.id,
        ...(type === 'sessionClosed' && { reason: 'REPLACED' }),
      })
    }
    return { token, session: present(session, claimed) }
  }

  /**
   * Validates a session credential for this doctor. Called for every doctor request that carries
   * one; the caller decides whether the request needs it. Throws with a code the client acts on.
   */
  async function resolve(doctorId, token, authVersion) {
    if (!token) throw unauthorized('Open the record with a share code.', 'SESSION_REQUIRED')
    const session = await ViewSession.findOne({ tokenHash: hashToken(String(token)) })
    if (!session || session.doctorId !== doctorId || (session.doctorAuthVersion ?? 0) !== authVersion) {
      throw unauthorized('This viewing session is not valid.', 'SESSION_REQUIRED')
    }
    const share = await Share.findById(session.shareId)
    if (session.status === 'revoked') {
      throw gone('The patient has stopped sharing these records.', 'REVOKED')
    }
    if (session.status === 'expired')
      throw gone('This viewing session has expired.', 'SESSION_EXPIRED')
    if (session.status !== 'active') {
      throw gone('This viewing session has ended.', 'SESSION_ENDED')
    }
    const t = now()
    if (!share || share.revokedAt) {
      await end(session, 'revoked')
      throw gone('The patient has stopped sharing these records.', 'REVOKED')
    }
    if (session.managedCode && share.currentSessionId !== session._id) {
      throw gone('This viewing session has ended.', 'SESSION_ENDED')
    }
    if (share.expiresAt <= t) {
      await end(session, 'expired', 'sessionExpired', 'SHARE_EXPIRED')
      throw gone('This share has expired.', 'EXPIRED')
    }
    if (session.expiresAt <= t || t - session.createdAt >= SESSION_MS) {
      await end(session, 'expired', 'sessionExpired', 'TIME_LIMIT')
      throw gone('This viewing session has expired.', 'SESSION_EXPIRED')
    }
    return { session, share }
  }

  const sameSession = (session, sessionId) => {
    if (session._id !== sessionId) throw forbidden('This is not your session.', 'SESSION_REQUIRED')
  }

  async function status(doctorId, token, sessionId, authVersion) {
    const { session, share } = await resolve(doctorId, token, authVersion)
    sameSession(session, sessionId)
    return present(session, share)
  }

  async function activity(doctorId, token, sessionId, authVersion) {
    const { session, share } = await resolve(doctorId, token, authVersion)
    sameSession(session, sessionId)
    return present(session, share)
  }

  /** Idempotent: closing a session that already ended is not an error. */
  async function close(doctorId, token, sessionId) {
    const session = token
      ? await ViewSession.findOne({ tokenHash: hashToken(String(token)) })
      : null
    if (!session || session.doctorId !== doctorId || session._id !== sessionId) {
      throw unauthorized('This viewing session is not valid.', 'SESSION_REQUIRED')
    }
    await end(session, 'closed', 'sessionClosed')
    return { id: session._id, status: session.status }
  }

  /** The original uploaded file, streamed only inside a live session and only if authorised. */
  async function file(doctorId, token, sessionId, documentId, authVersion) {
    const { session, share } = await resolve(doctorId, token, authVersion)
    sameSession(session, sessionId)
    if (!session.documentIds.includes(documentId) || !share.documentIds.includes(documentId)) {
      throw forbidden('This document is not part of the share.')
    }
    const doc = await MedicalDocument.findOne({
      _id: documentId,
      patientId: share.patientId,
      deletedAt: null,
    })
    if (!doc) throw notFound('Document not found.')
    if (!storage) throw new AppError(404, 'The original file is not available.', 'NO_FILE')
    return { mimeType: doc.mimeType, stream: await storage.stream(doc.fileKey) }
  }

  return { open, openQr, resolve, status, activity, close, file }
}
