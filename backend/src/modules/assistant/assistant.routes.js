import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'

const messageTurn = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().trim().min(1).max(1000),
})
const legacyTopic = z.object({ type: z.string().max(30), key: z.string().max(30).optional() })

const askBody = z.object({
  question: z.string().trim().min(2, 'Ask a question first.').max(500),
  history: z.array(z.union([messageTurn, legacyTopic])).max(8).optional(),
  language: z.enum(['en', 'hi', 'mr']).optional(),
})
const explainBody = z.object({
  documentId: z.string().min(1).max(40),
  language: z.enum(['en', 'hi', 'mr']).optional(),
})

export function assistantRoutes(config, assistant, limiter) {
  const router = Router()
  const guard = [requireAuth(config), requireRole('patient')]

  router.post(
    '/ask',
    guard,
    limiter,
    validate({ body: askBody }),
    asyncHandler(async (req, res) =>
      res.json(
        await assistant.ask(req.auth.id, req.body.question, {
          history: req.body.history,
          language: req.body.language,
        }),
      ),
    ),
  )
  router.post(
    '/explain',
    guard,
    limiter,
    validate({ body: explainBody }),
    asyncHandler(async (req, res) =>
      res.json(
        await assistant.explainDocument(req.auth.id, req.body.documentId, req.body.language),
      ),
    ),
  )
  return router
}
