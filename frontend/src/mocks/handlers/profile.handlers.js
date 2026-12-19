import { db } from '@/mocks/fixtures'
import { ApiError } from './ApiError'
import { register } from './router'

const KEY = 'mv:mock-profiles'

const stored = () => {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

/** Profiles of registered users persist like their accounts do; the demo profile is re-seeded. */
export const profileOf = (id) => db.profilesByPatient[id] ?? stored()[id] ?? null

const save = (id, profile) => {
  db.profilesByPatient[id] = profile
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...stored(), [id]: profile }))
  } catch {
    /* kept for this session only */
  }
}

const patient = (auth) => {
  if (!auth.user?.id) throw new ApiError(401, 'Sign in to continue.', 'UNAUTHENTICATED')
  if (auth.user.role !== 'patient') throw new ApiError(403, 'Not available.', 'FORBIDDEN')
  return auth.user
}

const clean = (list) =>
  (Array.isArray(list) ? list : []).map((s) => String(s).trim()).filter(Boolean)

const REQUIRED = [
  'fullName',
  'dateOfBirth',
  'gender',
  'contactPhone',
  'weightKg',
  'address',
  'city',
  'state',
  'pinCode',
  'emergencyName',
  'emergencyRelationship',
  'emergencyPhone',
  'preferredLanguage',
]

register('GET', '/patient/profile', ({ auth }) => ({ profile: profileOf(patient(auth).id) }), {
  latency: 200,
})

register('PUT', '/patient/profile', ({ auth, body }) => {
  const user = patient(auth)
  for (const key of REQUIRED) {
    if (body[key] === undefined || body[key] === null || body[key] === '') {
      throw new ApiError(422, `${key} is required.`, 'VALIDATION')
    }
  }
  const profile = {
    fullName: String(body.fullName).trim(),
    dateOfBirth: body.dateOfBirth,
    gender: body.gender,
    contactPhone: String(body.contactPhone).trim(),
    bloodGroup: body.bloodGroup || null,
    heightCm: body.heightCm == null ? null : Number(body.heightCm),
    weightKg: Number(body.weightKg),
    address: String(body.address).trim(),
    city: String(body.city).trim(),
    state: body.state,
    pinCode: String(body.pinCode).trim(),
    conditions: clean(body.conditions),
    allergies: clean(body.allergies),
    medications: clean(body.medications),
    surgeries: clean(body.surgeries),
    hospitalisations: clean(body.hospitalisations),
    emergencyName: String(body.emergencyName).trim(),
    emergencyRelationship: body.emergencyRelationship,
    emergencyPhone: String(body.emergencyPhone).trim(),
    preferredLanguage: body.preferredLanguage,
    accessibility: clean(body.accessibility),
    completedAt: profileOf(user.id)?.completedAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  save(user.id, profile)

  // Allergies feed the passport and the assistant. "Penicillin - rash" keeps the reaction.
  db.allergiesByPatient[user.id] = profile.allergies.map((entry, i) => {
    const [substance, ...rest] = entry.split(/\s+-\s+/)
    return {
      id: `al_${i}_${substance.toLowerCase().replace(/\W+/g, '')}`,
      substance: substance.trim(),
      reaction: rest.join(' - ').trim() || null,
      source: 'patient',
    }
  })
  return { profile }
})
