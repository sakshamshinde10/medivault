import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { runWithViewing } from '../../lib/requestContext.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'

export const VIEWING_HEADER = 'x-viewing-session'
const id = z.string().min(1).max(40)
const openBody = z.object({
  code: z.string().trim().min(4).max(40),
  method: z.enum(['qr', 'code']).default('code'),
})

/**
 * Doctor routes run inside this context: if the request carries a viewing-session credential it
 * is validated now, and the outcome (session or error) is what the share service's gate reads.
 * A request without one is fine for routes that do not touch a patient's records.
 */
export const viewingContext = (sessions) => async (req, _res, next) => {
  const token = req.headers[VIEWING_HEADER]
  // Session routes validate the credential themselves; polling them must not count as activity.
  if (!token || req.path.startsWith('/doctor/sessions'))
    return runWithViewing({ session: null, error: null }, next)
  let viewing
  try {
    const { session } = await sessions.resolve(req.auth.id, token, req.auth.version)
    viewing = { session, error: null }
  } catch (error) {
    viewing = { session: null, error }
  }
  return runWithViewing(viewing, next)
}

export function sessionRoutes(config, sessions, redeemLimiter) {
  const router = Router()
  const doctor = [requireAuth(config), requireRole('doctor')]
  const token = (req) => req.headers[VIEWING_HEADER]

  router.post(
    '/doctor/sessions',
    redeemLimiter,
    doctor,
    validate({ body: openBody }),
    asyncHandler(async (req, res) =>
      res.status(201).json(await sessions.open(req.auth.id, req.body.code, req.auth.version)),
    ),
  )
  const params = validate({ params: z.object({ sessionId: id }) })
  router.get(
    '/doctor/sessions/:sessionId',
    doctor,
    params,
    asyncHandler(async (req, res) =>
      res.json(await sessions.status(req.auth.id, token(req), req.params.sessionId, req.auth.version)),
    ),
  )
  router.post(
    '/doctor/sessions/:sessionId/activity',
    doctor,
    params,
    asyncHandler(async (req, res) =>
      res.json(await sessions.activity(req.auth.id, token(req), req.params.sessionId, req.auth.version)),
    ),
  )
  router.post(
    '/doctor/sessions/:sessionId/close',
    doctor,
    params,
    asyncHandler(async (req, res) =>
      res.json(await sessions.close(req.auth.id, token(req), req.params.sessionId)),
    ),
  )
  router.get(
    '/doctor/sessions/:sessionId/documents/:documentId/file',
    doctor,
    validate({ params: z.object({ sessionId: id, documentId: id }) }),
    asyncHandler(async (req, res) => {
      const f = await sessions.file(
        req.auth.id,
        token(req),
        req.params.sessionId,
        req.params.documentId,
        req.auth.version,
      )
      res.set({
        'Content-Type': f.mimeType,
        'Content-Disposition': 'inline',
        'Cache-Control': 'no-store, private',
        'X-Content-Type-Options': 'nosniff',
      })
      f.stream.pipe(res)
    }),
  )
  return router
}
