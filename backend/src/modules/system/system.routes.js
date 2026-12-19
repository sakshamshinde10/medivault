import { Router } from 'express'
import { dbReady } from '../../db/connect.js'
import { asyncHandler } from '../../lib/asyncHandler.js'

export function systemRoutes({ vectors } = {}) {
  const router = Router()

  // Liveness: the process is up. No dependencies, so a platform can restart it if this fails.
  router.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }))

  // Readiness: can it serve traffic? MongoDB is required; search only degrades the assistant.
  router.get(
    '/ready',
    asyncHandler(async (_req, res) => {
      const database = dbReady()
      const search = vectors ? await vectors.ping() : false
      res.status(database ? 200 : 503).json({
        status: database ? 'ready' : 'unavailable',
        checks: { database, vectors: search },
      })
    }),
  )

  return router
}
