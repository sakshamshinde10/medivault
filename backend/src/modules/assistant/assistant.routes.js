import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'

const askBody = z.object({ question: z.string().trim().min(2, 'Ask a question first.').max(500) })
const explainBody = z.object({ documentId: z.string().min(1).max(40) })

export function assistantRoutes(config, assistant, limiter) {
  const router = Router()
  const guard = [requireAuth(config), requireRole('patient')]

  router.post(
    '/ask',
    guard,
    limiter,
    validate({ body: askBody }),
    asyncHandler(async (req, res) => res.json(await assistant.ask(req.auth.id, req.body.question))),
  )
  router.post(
    '/explain',
    guard,
    validate({ body: explainBody }),
    asyncHandler(async (req, res) =>
      res.json(await assistant.explainDocument(req.auth.id, req.body.documentId)),
    ),
  )
  return router
}
