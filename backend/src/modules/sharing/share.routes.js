import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { MAX_SHARE_HOURS } from './share.service.js'

const id = z.string().min(1).max(40)
export const createBody = z.object({
  documentIds: z.array(id).min(1, 'Choose at least one document.').max(100),
  expiresInHours: z.number().int().min(1).max(MAX_SHARE_HOURS),
  includeTimeline: z.boolean().default(false),
  includeProfile: z.boolean().default(false),
  purpose: z.string().trim().max(120).default(''),
})
const redeemBody = z.object({ code: z.string().trim().min(4).max(20) })

export function shareRoutes(config, service, sessions, redeemLimiter, context) {
  const router = Router()
  // Per route: this router is mounted at /api/v1 and must not guard unrelated paths.
  const patient = [requireAuth(config), requireRole('patient')]
  const doctor = [requireAuth(config), requireRole('doctor'), context]

  router.get(
    '/shares',
    patient,
    asyncHandler(async (req, res) => res.json(await service.list(req.auth.id))),
  )
  router.post(
    '/shares',
    patient,
    validate({ body: createBody }),
    asyncHandler(async (req, res) =>
      res.status(201).json(await service.create(req.auth.id, req.body)),
    ),
  )
  router.post(
    '/shares/:shareId/revoke',
    patient,
    validate({ params: z.object({ shareId: id }) }),
    asyncHandler(async (req, res) =>
      res.json(await service.revoke(req.auth.id, req.params.shareId)),
    ),
  )
  router.get(
    '/access-log',
    patient,
    asyncHandler(async (req, res) => res.json(await service.accessLog(req.auth.id))),
  )
  router.post(
    '/shares/:shareId/reactivate',
    patient,
    validate({ params: z.object({ shareId: id }) }),
    asyncHandler(async (req, res) =>
      res.json(await service.reactivate(req.auth.id, req.params.shareId)),
    ),
  )

  router.get(
    '/doctor/shares',
    doctor,
    asyncHandler(async (req, res) => res.json(await service.doctorShares(req.auth.id))),
  )
  router.post(
    '/doctor/redeem',
    redeemLimiter,
    doctor,
    validate({ body: redeemBody }),
    asyncHandler(async (req, res) => {
      const result = await sessions.open(req.auth.id, req.body.code, req.auth.version)
      res.json({ ...result, shareId: result.session.shareId })
    }),
  )
  router.get(
    '/doctor/shares/:shareId',
    doctor,
    validate({ params: z.object({ shareId: id }) }),
    asyncHandler(async (req, res) =>
      res.json(await service.openShare(req.auth.id, req.params.shareId)),
    ),
  )
  router.get(
    '/doctor/shares/:shareId/documents/:documentId',
    doctor,
    validate({ params: z.object({ shareId: id, documentId: id }) }),
    asyncHandler(async (req, res) =>
      res.json(await service.openDocument(req.auth.id, req.params.shareId, req.params.documentId)),
    ),
  )
  return router
}
