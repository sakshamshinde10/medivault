import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'

const conflictParams = z.object({ conflictId: z.string().min(1).max(40) })
const conflictAction = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('resolve'),
    choice: z.string().min(1).max(40),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({ action: z.literal('dismiss'), note: z.string().trim().min(1).max(500) }),
  z.object({ action: z.literal('reopen') }),
])
const explainBody = z.object({
  documentId: z.string().min(1).max(40),
  fieldId: z.string().min(1).max(10),
  language: z.enum(['en', 'hi', 'mr']).optional(),
})

export function healthRoutes(config, health, limiter) {
  const router = Router()
  // Per route, not router.use: this router is mounted at /api/v1 and must not catch other paths.
  const guard = [requireAuth(config), requireRole('patient')]
  const id = (req) => req.auth.id

  router.get(
    '/patient/dashboard',
    guard,
    asyncHandler(async (req, res) => res.json(await health.dashboard(id(req)))),
  )
  router.get(
    '/patient/timeline',
    guard,
    asyncHandler(async (req, res) => res.json(await health.timeline(id(req)))),
  )
  router.get(
    '/patient/labs',
    guard,
    asyncHandler(async (req, res) => res.json(await health.labs(id(req)))),
  )
  router.get(
    '/patient/passport',
    guard,
    asyncHandler(async (req, res) => res.json(await health.passport(id(req)))),
  )

  router.patch(
    '/conflicts/:conflictId',
    guard,
    validate({ params: conflictParams, body: conflictAction }),
    asyncHandler(async (req, res) =>
      res.json(await health.updateConflict(id(req), req.params.conflictId, req.body)),
    ),
  )

  // Each explanation is a model call, so it is rate limited more tightly than normal reads.
  router.post(
    '/patient/explain',
    guard,
    limiter,
    validate({ body: explainBody }),
    asyncHandler(async (req, res) => res.json(await health.explainField(id(req), req.body))),
  )

  return router
}
