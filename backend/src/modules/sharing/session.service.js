import { randomBytes } from 'node:crypto'
import { AppError, forbidden, gone, notFound, unauthorized } from '../../lib/errors.js'
import { hashToken } from '../../lib/tokens.js'
import { MedicalDocument } from '../documents/document.model.js'
import { readable } from '../health/derive.js'
import { Share, statusOf } from './share.model.js'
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
    session.status = status
    session.endedAt = now()
    await session.save()
    if (logType) {
      const doctor = await shares.doctorOf(session.doctorId)
      await shares.log(session.patientId, session.shareId, logType, doctor.name, { reason })
    }
  }

  async function open(doctorId, rawCode, method = 'code') {
    const doctor = await shares.doctorOf(doctorId)
    const code = String(rawCode).trim().toUpperCase()
    if (!CODE_SHAPE.test(code)) {
      throw notFound('This is not a MedPass share code.', 'INVALID_CODE')
    }
    const share = await shares.findByCode(code)
    if (!share) throw notFound('We could not find a share with that code.', 'INVALID_CODE')

    return issue(doctor, share, method)
  }

  async function openQr(doctorId, patientId, shareId) {
    const doctor = await shares.doctorOf(doctorId)
    const share = await Share.findOne({ _id: shareId, patientId, qrDoctorId: doctorId })
    if (!share) throw notFound('Sharing request not found.')
    return issue(doctor, share, 'qr')
  }

  async function issue(doctor, share, method) {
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

    await shares.grant(doctor, share)
    // One live session per doctor and record: opening again replaces the earlier one.
    const earlier = await ViewSession.find({ doctorId, shareId: share._id, status: 'active' })
    for (const e of earlier) await end(e, 'replaced')

    const token = randomBytes(32).toString('base64url')
    const t = now()
    const session = await ViewSession.create({
      doctorId,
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

  /**
   * Validates a session credential for this doctor. Called for every doctor request that carries
   * one; the caller decides whether the request needs it. Throws with a code the client acts on.
   */
  async function resolve(doctorId, token) {
    if (!token) throw unauthorized('Open the record with a share code.', 'SESSION_REQUIRED')
    const session = await ViewSession.findOne({ tokenHash: hashToken(String(token)) })
    if (!session || session.doctorId !== doctorId) {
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

  async function status(doctorId, token, sessionId) {
    const { session, share } = await resolve(doctorId, token)
    sameSession(session, sessionId)
    return present(session, share)
  }

  async function activity(doctorId, token, sessionId) {
    const { session, share } = await resolve(doctorId, token)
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
  async function file(doctorId, token, sessionId, documentId) {
    const { session, share } = await resolve(doctorId, token)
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
