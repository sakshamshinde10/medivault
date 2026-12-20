import { randomBytes, randomInt } from 'node:crypto'
import mongoose from 'mongoose'
import { AppError, forbidden, gone, notFound } from '../../lib/errors.js'
import { currentViewing } from '../../lib/requestContext.js'
import { hashToken } from '../../lib/tokens.js'
import { ViewSession } from './session.model.js'
import { MedicalDocument } from '../documents/document.model.js'
import { Conflict } from '../health/conflict.model.js'
import { findGaps, readable } from '../health/derive.js'
import { User } from '../auth/user.model.js'
import { AccessLog, Share, statusOf } from './share.model.js'

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I: easy to read aloud or copy
const HOUR = 3_600_000
export const MAX_SHARE_HOURS = 24 * 30

// sanitizeFilter neutralises operators; this one is built by us, from ids we already hold.
const inIds = (ids) => mongoose.trusted({ $in: ids })

const makeCode = () => {
  const chunk = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  return `MV-${chunk()}-${chunk()}`
}

export function createShareService({ now = () => new Date(), audit = async () => {} } = {}) {
  const log = (patientId, shareId, type, actor, extra = {}) =>
    AccessLog.create({ patientId, shareId, type, actor, at: now(), ...extra })

  async function present(share) {
    const docs = await MedicalDocument.find({
      patientId: share.patientId,
      _id: inIds(share.documentIds),
    }).select('title date')
    const byId = new Map(docs.map((d) => [d._id, d]))
    return {
      id: share._id,
      code: share.qrDoctorId ? null : share.code,
      status: statusOf(share, now()),
      createdAt: share.createdAt.toISOString(),
      expiresAt: share.expiresAt.toISOString(),
      revokedAt: share.revokedAt?.toISOString() ?? null,
      includeTimeline: share.includeTimeline,
      includeProfile: share.includeProfile,
      purpose: share.purpose ?? '',
      documents: share.documentIds.map((id) => ({
        id,
        title: byId.get(id)?.title ?? '',
        date: byId.get(id)?.date ?? null,
      })),
      viewers: [...new Set(share.grants.map((g) => g.doctorName))],
    }
  }

  // ---- patient ----------------------------------------------------------------------------

  async function list(patientId) {
    const shares = await Share.find({ patientId }).sort({ createdAt: -1 })
    return Promise.all(shares.map(present))
  }

  async function create(
    patientId,
    { documentIds, expiresInHours, includeTimeline, includeProfile, purpose },
    qrDoctorId,
  ) {
    const unique = [...new Set(documentIds)]
    // Only the patient's own, successfully read documents can be shared.
    const docs = readable(await MedicalDocument.find({ patientId, _id: inIds(unique) }))
    if (docs.length !== unique.length) {
      throw new AppError(422, 'Choose documents from your own records.', 'VALIDATION', {
        documentIds: 'One or more documents were not found.',
      })
    }
    const user = await User.findById(patientId)
    let share
    let code
    for (let attempt = 0; attempt < 5 && !share; attempt++) {
      try {
        code = qrDoctorId ? 'QR-' + randomBytes(24).toString('hex') : makeCode()
        share = await Share.create({
          patientId,
          patientName: user.name,
          code,
          qrDoctorId,
          codeHash: hashToken(code),
          documentIds: unique,
          includeTimeline,
          includeProfile: Boolean(includeProfile),
          purpose: purpose ?? '',
          createdAt: now(),
          expiresAt: new Date(now().getTime() + expiresInHours * HOUR),
        })
      } catch (err) {
        if (err.code !== 11000) throw err // only a code collision is worth another try
      }
    }
    if (!share)
      throw new AppError(500, 'Could not create the share. Please try again.', 'CODE_FAILED')
    await log(patientId, share._id, 'created', 'patient')
    return present(share)
  }

  async function revoke(patientId, shareId) {
    const share = await Share.findOne({ _id: shareId, patientId })
    if (!share) throw notFound('Share not found.')
    if (statusOf(share, now()) === 'active') {
      share.revokedAt = now()
      await share.save()
      await log(patientId, share._id, 'revoked', 'patient')
      await ViewSession.updateMany(
        { shareId: share._id, status: 'active' },
        { status: 'revoked', endedAt: now() },
      )
    }
    return present(share)
  }

  async function accessLog(patientId) {
    const [entries, shares] = await Promise.all([
      AccessLog.find({ patientId }).sort({ at: -1 }).limit(500),
      Share.find({ patientId }).select('code qrDoctorId'),
    ])
    const codes = new Map(shares.map((s) => [s._id, s.qrDoctorId ? null : s.code]))
    return entries.map((e) => ({
      id: e._id,
      shareId: e.shareId,
      shareCode: codes.get(e.shareId) ?? null,
      type: e.type,
      actor: e.actor,
      at: e.at.toISOString(),
      ...(e.documentTitle ? { documentTitle: e.documentTitle } : {}),
      ...(e.reason ? { reason: e.reason } : {}),
    }))
  }

  // ---- doctor -----------------------------------------------------------------------------

  /** A share the doctor redeemed. Anything else is "not found", never "exists but not yours". */
  async function granted(doctorId, shareId) {
    const share = await Share.findOne({ _id: shareId, 'grants.doctorId': doctorId })
    if (!share) throw notFound('This record was not shared with you.')
    return share
  }

  function requireActive(share) {
    const status = statusOf(share, now())
    if (status === 'revoked')
      throw gone('The patient has stopped sharing these records.', 'REVOKED')
    if (status === 'expired') throw gone('This share has expired.', 'EXPIRED')
  }

  /**
   * Reading a patient's records, or writing under their share, needs an active viewing session
   * for exactly this share. Being on the share's grant list is no longer enough.
   */
  function gate(share) {
    const ctx = currentViewing()
    if (ctx?.error) throw ctx.error
    if (!ctx?.session || ctx.session.shareId !== share._id) {
      throw forbidden(
        'Request patient approval again or enter a valid share code.',
        'SESSION_REQUIRED',
      )
    }
    return ctx.session
  }

  /** Share lookup by hash first (new shares), then the legacy plain code. */
  async function findByCode(rawCode) {
    const code = String(rawCode).trim().toUpperCase()
    const share =
      (await Share.findOne({ codeHash: hashToken(code) })) ?? (await Share.findOne({ code }))
    return share?.qrDoctorId ? null : share
  }

  async function grant(doctor, share) {
    if (!share.grants.some((g) => g.doctorId === doctor.id)) {
      share.grants.push({ doctorId: doctor.id, doctorName: doctor.name, at: now() })
      await share.save()
      await log(share.patientId, share._id, 'redeemed', doctor.name)
    }
  }

  async function doctorShares(doctorId) {
    const shares = await Share.find({ 'grants.doctorId': doctorId }).sort({ expiresAt: -1 })
    return shares.map((s) => ({
      id: s._id,
      patientName: s.patientName,
      status: statusOf(s, now()),
      expiresAt: s.expiresAt.toISOString(),
      revokedAt: s.revokedAt?.toISOString() ?? null,
      documentCount: s.documentIds.length,
    }))
  }

  const doctorOf = async (doctorId) => {
    const user = await User.findById(doctorId).select('name')
    if (!user) throw forbidden('Your account could not be found.')
    return { id: doctorId, name: user.name }
  }

  async function redeem(doctorId, rawCode) {
    const doctor = await doctorOf(doctorId)
    const share = await findByCode(rawCode)
    if (!share) throw notFound('We could not find a share with that code.', 'INVALID_CODE')
    requireActive(share)
    await grant(doctor, share)
    return { shareId: share._id }
  }

  async function openShare(doctorId, shareId) {
    const doctor = await doctorOf(doctorId)
    const share = await granted(doctor.id, shareId)
    requireActive(share)
    const session = gate(share)
    const allowed = share.documentIds.filter((id) => session.documentIds.includes(id))
    await log(share.patientId, share._id, 'opened', doctor.name)
    await audit(doctor.id, share, 'recordOpened')

    const docs = readable(
      await MedicalDocument.find({ patientId: share.patientId, _id: inIds(allowed) }),
    ).sort((a, b) => b.date.localeCompare(a.date))

    let flags = null
    if (share.includeTimeline) {
      const [conflicts, all] = await Promise.all([
        Conflict.find({ patientId: share.patientId, status: 'open' }),
        MedicalDocument.find({ patientId: share.patientId }),
      ])
      flags = {
        conflicts: conflicts
          .filter((c) => c.sides.some((s) => share.documentIds.includes(s.documentId)))
          .map((c) => ({
            id: c._id,
            subject: c.subject,
            sides: c.sides
              .filter((side) => allowed.includes(side.documentId))
              .map(({ documentId, date, value }) => ({ documentId, date, value })),
          })),
        gaps: findGaps(readable(all), now()),
      }
    }
    return {
      id: share._id,
      patientName: share.patientName,
      expiresAt: share.expiresAt.toISOString(),
      includeTimeline: share.includeTimeline,
      includeProfile: share.includeProfile,
      purpose: share.purpose ?? '',
      documents: docs.map((d) => ({
        id: d._id,
        type: d.type,
        title: d.title,
        facility: d.facility,
        date: d.date,
        status: d.status,
      })),
      flags,
    }
  }

  async function openDocument(doctorId, shareId, documentId) {
    const doctor = await doctorOf(doctorId)
    const share = await granted(doctor.id, shareId)
    requireActive(share)
    const session = gate(share)
    if (!share.documentIds.includes(documentId) || !session.documentIds.includes(documentId)) {
      throw forbidden('This document is not part of the share.')
    }
    const doc = await MedicalDocument.findOne({
      _id: documentId,
      patientId: share.patientId,
      deletedAt: null,
    })
    if (!doc || ['processing', 'failed'].includes(doc.status)) throw notFound('Document not found.')
    await log(share.patientId, share._id, 'viewedDocument', doctor.name, {
      documentTitle: doc.title,
    })
    await audit(doctor.id, share, 'documentAccessed', { label: doc.title, refId: doc._id })
    return {
      id: doc._id,
      type: doc.type,
      title: doc.title,
      facility: doc.facility,
      date: doc.date,
      status: doc.status,
      mimeType: doc.mimeType,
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
  }

  /**
   * The single permission gate for everything a doctor does with a patient's records: the doctor
   * must have redeemed this share, and it must not be revoked or expired. Returns the share and
   * the doctor so callers never re-derive identity from the request.
   */
  async function access(doctorId, shareId) {
    const doctor = await doctorOf(doctorId)
    const share = await granted(doctor.id, shareId)
    requireActive(share)
    gate(share)
    return { share, doctor }
  }

  const grantedShareOf = async (doctorId, shareId) => granted(doctorId, shareId)

  return {
    list,
    create,
    revoke,
    accessLog,
    doctorShares,
    redeem,
    openShare,
    openDocument,
    access,
    granted: grantedShareOf,
    statusOf: (share) => statusOf(share, now()),
    doctorOf,
    log,
    findByCode,
    grant,
    requireActive,
  }
}
