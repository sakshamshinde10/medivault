import { Router } from 'express'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { encryptFieldsInDoc } from '../../lib/crypto/fieldEncryption.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { User } from '../auth/user.model.js'
import { PatientProfile, profileJson } from './profile.model.js'
import { preferencesSchema, profileSchema } from './profile.schema.js'

const PROFILE_ENCRYPTED_FIELDS = [
  'conditions[]',
  'allergies[]',
  'medications[]',
  'surgeries[]',
  'hospitalisations[]',
]

const defaultPreferences = (user, profile) => ({
  preferredLanguage: profile?.preferredLanguage ?? user?.preferences?.preferredLanguage ?? 'en',
  accessibility: profile?.accessibility ?? user?.preferences?.accessibility ?? [],
})

export function profileRoutes(config) {
  const router = Router()
  router.use(requireAuth(config), requireRole('patient'))

  router.get('/profile/status', asyncHandler(async (req, res) => {
    const profile = await PatientProfile.exists({ patientId: req.auth.id })
    res.json({ complete: Boolean(profile) })
  }))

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
      const accessibility = [...new Set(req.body.accessibility ?? [])]
      const payload = encryptFieldsInDoc(
        {
          ...req.body,
          accessibility,
          patientId: req.auth.id,
          completedAt: existing?.completedAt ?? new Date(),
        },
        PROFILE_ENCRYPTED_FIELDS,
      )
      const profile = await PatientProfile.findOneAndUpdate(
        { patientId: req.auth.id },
        payload,
        { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
      )
      // Keep lightweight User.preferences synced with the full profile.
      await User.updateOne(
        { _id: req.auth.id },
        {
          $set: {
            'preferences.preferredLanguage': profile.preferredLanguage,
            'preferences.accessibility': accessibility,
            profileComplete: true,
          },
        },
      )
      res.json({ profile: profileJson(profile) })
    }),
  )

  // Lightweight preferences endpoints — work both before and after full onboarding.
  router.get(
    '/preferences',
    asyncHandler(async (req, res) => {
      const [user, profile] = await Promise.all([
        User.findById(req.auth.id).select('preferences'),
        PatientProfile.findOne({ patientId: req.auth.id }).select('preferredLanguage accessibility'),
      ])
      res.json({ preferences: defaultPreferences(user, profile) })
    }),
  )

  router.patch(
    '/preferences',
    validate({ body: preferencesSchema }),
    asyncHandler(async (req, res) => {
      const [user, profile] = await Promise.all([
        User.findById(req.auth.id).select('preferences'),
        PatientProfile.findOne({ patientId: req.auth.id }).select('preferredLanguage accessibility'),
      ])
      const current = defaultPreferences(user, profile)
      const next = {
        preferredLanguage: req.body.preferredLanguage ?? current.preferredLanguage,
        accessibility:
          req.body.accessibility !== undefined
            ? [...new Set(req.body.accessibility)]
            : current.accessibility,
      }

      const updates = [
        User.updateOne(
          { _id: req.auth.id },
          {
            $set: {
              'preferences.preferredLanguage': next.preferredLanguage,
              'preferences.accessibility': next.accessibility,
            },
          },
        ),
      ]
      if (profile) {
        updates.push(
          PatientProfile.updateOne(
            { patientId: req.auth.id },
            {
              $set: {
                preferredLanguage: next.preferredLanguage,
                accessibility: next.accessibility,
              },
            },
          ),
        )
      }
      await Promise.all(updates)
      res.json({ preferences: next })
    }),
  )

  return router
}
