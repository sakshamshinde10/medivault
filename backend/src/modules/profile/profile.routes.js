import { Router } from 'express'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { PatientProfile, profileJson } from './profile.model.js'
import { profileSchema } from './profile.schema.js'

export function profileRoutes(config) {
  const router = Router()
  router.use(requireAuth(config), requireRole('patient'))

  // null (not 404) before onboarding: the frontend uses it to send new patients to the form.
  router.get(
    '/profile',
    asyncHandler(async (req, res) => {
      const profile = await PatientProfile.findOne({ patientId: req.auth.id })
      res.json({ profile: profile ? profileJson(profile) : null })
    }),
  )

  router.put(
    '/profile',
    validate({ body: profileSchema }),
    asyncHandler(async (req, res) => {
      const existing = await PatientProfile.findOne({ patientId: req.auth.id }).select(
        'completedAt',
      )
      const profile = await PatientProfile.findOneAndUpdate(
        { patientId: req.auth.id },
        { ...req.body, patientId: req.auth.id, completedAt: existing?.completedAt ?? new Date() },
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
      )
      res.json({ profile: profileJson(profile) })
    }),
  )

  return router
}
