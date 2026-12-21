import { randomBytes } from 'node:crypto'
import { Router } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { hashToken } from '../../lib/tokens.js'
import { gone, notFound } from '../../lib/errors.js'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { createBody } from './share.routes.js'

// The public QR token and the doctor's private polling ID are independent.
const requestSchema = new mongoose.Schema({
  _id: String,
  tokenHash: { type: String, unique: true, required: true },
  doctorId: { type: String, required: true },
  patientId: String,
  shareId: String,
  state: { type: String, default: 'waiting' },
  expiresAt: { type: Date, required: true },
})
// Keep terminal states briefly to distinguish used codes from invalid ones.
requestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 })
const Request = mongoose.model('QrRequest', requestSchema)
const secret = () => randomBytes(32).toString('base64url')
const key = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const tokenBody = z.object({ token: key })
const used = () => gone('This QR code has already been used or closed.', 'QR_USED')
const expired = () => gone('This QR code has expired.', 'QR_EXPIRED')

export function qrRoutes(config, shares, sessions, now, limiter) {
  const router = Router()
  const doctor = [requireAuth(config), requireRole('doctor')]
  const patient = [requireAuth(config), requireRole('patient'), limiter]
  const params = validate({ params: z.object({ id: key }) })
  const live = () => mongoose.trusted({ $gt: now() })

  router.post(
    '/doctor/qr',
    doctor,
    limiter,
    asyncHandler(async (req, res) => {
      const doctor = await shares.doctorOf(req.auth.id)
      const token = secret()
      const request = await Request.create({
        _id: secret(),
        tokenHash: hashToken(token),
        doctorId: doctor.id,
        expiresAt: new Date(+now() + 3 * 60_000),
      })
      res.status(201).json({
        id: request.id,
        token,
        doctorName: doctor.name,
        expiresAt: request.expiresAt,
        serverTime: now(),
      })
    }),
  )

  async function lookup(token) {
    const request = await Request.findOne({ tokenHash: hashToken(token) })
    if (!request) throw notFound('Invalid QR code.', 'QR_INVALID')
    if (request.expiresAt <= now()) throw expired()
    if (request.state !== 'waiting') throw used()
    return request
  }

  router.post(
    '/qr/verify',
    patient,
    validate({ body: tokenBody }),
    asyncHandler(async (req, res) => {
      const request = await lookup(req.body.token)
      const doctor = await shares.doctorOf(request.doctorId)
      res.json({ doctorName: doctor.name, expiresAt: request.expiresAt })
    }),
  )

  router.post(
    '/qr/decline',
    patient,
    validate({ body: tokenBody }),
    asyncHandler(async (req, res) => {
      const request = await lookup(req.body.token)
      const result = await Request.updateOne(
        { _id: request.id, state: 'waiting', expiresAt: live() },
        { state: 'declined' },
      )
      if (!result.modifiedCount) throw used()
      res.json({ state: 'declined' })
    }),
  )

  router.post(
    '/qr/approve',
    patient,
    validate({ body: createBody.merge(tokenBody) }),
    asyncHandler(async (req, res) => {
      const request = await lookup(req.body.token)
      const patientId = req.auth.id
      const reserved = await Request.updateOne(
        { _id: request.id, state: 'waiting', expiresAt: live() },
        { state: 'approving', patientId },
      )
      if (!reserved.modifiedCount) throw used()
      let share
      try {
        share = await shares.create(patientId, req.body, request.doctorId)
      } catch (error) {
        await Request.updateOne(
          { _id: request.id, state: 'approving', patientId },
          { state: 'waiting', $unset: { patientId: 1 } },
        )
        throw error
      }
      const approved = await Request.updateOne(
        { _id: request.id, patientId, state: 'approving', expiresAt: live() },
        { state: 'approved', shareId: share.id },
      )
      if (!approved.modifiedCount) {
        await shares.revoke(patientId, share.id)
        throw used()
      }
      res.status(201).json({ shareId: share.id })
    }),
  )

  router.post(
    '/doctor/qr/:id/poll',
    doctor,
    params,
    asyncHandler(async (req, res) => {
      const owner = { _id: req.params.id, doctorId: req.auth.id }
      const request = await Request.findOne(owner)
      if (!request) throw notFound('Request not found.', 'QR_INVALID')
      if (request.expiresAt <= now()) throw expired()
      if (['waiting', 'approving', 'declined'].includes(request.state)) {
        return res.json({ state: request.state })
      }
      // Only one concurrent poll may issue the session.
      const claimed = await Request.findOneAndUpdate(
        { ...owner, state: 'approved', expiresAt: live() },
        { state: 'consumed' },
      )
      if (!claimed) throw used()
      res.json(await sessions.openQr(owner.doctorId, claimed.patientId, claimed.shareId, req.auth.version))
    }),
  )

  router.delete(
    '/doctor/qr/:id',
    doctor,
    params,
    asyncHandler(async (req, res) => {
      const cancelled = await Request.findOneAndUpdate(
        {
          _id: req.params.id,
          doctorId: req.auth.id,
          state: mongoose.trusted({ $in: ['waiting', 'approving', 'approved'] }),
        },
        { state: 'closed' },
      )
      if (cancelled?.shareId) await shares.revoke(cancelled.patientId, cancelled.shareId)
      res.sendStatus(204)
    }),
  )
  return router
}
