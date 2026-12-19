import { LIST_FIELDS } from '@/lib/validation/profile'

const toList = (text) =>
  text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

/** Stored profile -> form values. Lists become one-per-line text with a "none" switch. */
export function toFormValues(profile, { name, language }) {
  const list = (key) => ({
    none: Boolean(profile) && (profile[key]?.length ?? 0) === 0,
    text: (profile?.[key] ?? []).join('\n'),
  })
  return {
    fullName: profile?.fullName ?? name ?? '',
    dateOfBirth: profile?.dateOfBirth ?? '',
    gender: profile?.gender ?? '',
    bloodGroup: profile?.bloodGroup ?? '',
    contactPhone: profile?.contactPhone ?? '',
    heightCm: profile?.heightCm ?? undefined,
    weightKg: profile?.weightKg,
    address: profile?.address ?? '',
    city: profile?.city ?? '',
    state: profile?.state ?? '',
    pinCode: profile?.pinCode ?? '',
    ...Object.fromEntries(LIST_FIELDS.map((k) => [k, list(k)])),
    emergencyName: profile?.emergencyName ?? '',
    emergencyRelationship: profile?.emergencyRelationship ?? '',
    emergencyPhone: profile?.emergencyPhone ?? '',
    preferredLanguage: profile?.preferredLanguage ?? language,
    accessibility: profile?.accessibility ?? [],
  }
}

/** Form values -> API body. */
export function toApiBody(values) {
  return {
    ...values,
    heightCm: Number.isFinite(values.heightCm) ? values.heightCm : null,
    ...Object.fromEntries(
      LIST_FIELDS.map((k) => [k, values[k].none ? [] : toList(values[k].text)]),
    ),
  }
}
