import { useState } from 'react'
import { Check, Contact, Copy, Phone, Ruler, UserRound } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { IconChip, InfoTile } from '@/components/shared/surfaces'
import { selectUser } from '@/features/auth/authSlice'
import { ageYears } from '@/lib/validation/profile'

function Group({ icon, title, children }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <IconChip icon={icon} tone="navy" className="size-7 rounded-md [&_svg]:size-3.5" />
        <h3 className="text-small font-semibold text-ink">{title}</h3>
      </div>
      <dl className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">{children}</dl>
    </div>
  )
}

/** Permanent MediVault Patient ID card with copy button. Identifies the patient; grants NO record access. */
export function PatientIdBanner({ patientCode }) {
  const [copied, setCopied] = useState(false)
  if (!patientCode) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(patientCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-600/25 bg-teal-50/70 px-4 py-3">
      <div>
        <p className="text-caption font-semibold tracking-wide text-teal-800 uppercase">
          MediVault Patient ID
        </p>
        <p className="font-mono text-base font-bold tracking-wider text-navy-900">{patientCode}</p>
        <p className="text-caption text-muted">
          Share this ID to start a consultation. It does not grant access to uploaded documents.
        </p>
      </div>
      <button
        type="button"
        onClick={copy}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-teal-600/30 bg-white px-3 text-small font-semibold text-teal-800 hover:bg-teal-50 print:hidden"
      >
        {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
        {copied ? 'Copied' : 'Copy ID'}
      </button>
    </div>
  )
}

/** What the patient told us themselves, grouped, and labelled as self-reported. Empty fields stay hidden. */
export function ProfileSummary({ profile }) {
  const { t } = useTranslation(['passport', 'profile'])
  const user = useSelector(selectUser)
  const p = (key, opts) => t(key, { ns: 'profile', ...opts })
  const location = [profile.city, profile.state].filter(Boolean).join(', ')
  const emergency = profile.emergencyName
    ? `${profile.emergencyName} · ${p(`emergency.relationships.${profile.emergencyRelationship}`)}`
    : null

  return (
    <section
      aria-labelledby="p-profile"
      className="overflow-hidden rounded-xl border border-line bg-surface shadow-card"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-tint-navy px-5 py-3.5">
        <div>
          <h2 id="p-profile" className="text-h4">
            {t('profile.title')}
          </h2>
          <p className="text-caption text-muted">{t('profile.selfReported')}</p>
        </div>
        <Link
          to="/app/profile"
          className="text-small font-semibold text-teal-700 hover:underline print:hidden"
        >
          {t('profile.edit')}
        </Link>
      </header>
      <div className="space-y-5 p-5">
        <PatientIdBanner patientCode={user?.patientCode} />

        <Group icon={UserRound} title={t('profile.groups.basic')}>
          <InfoTile label={t('profile.ageLabel')}>
            {t('profile.age', { count: ageYears(profile.dateOfBirth) })}
          </InfoTile>
          {profile.gender && (
            <InfoTile label={p('personal.gender')}>
              {p(`personal.genders.${profile.gender}`)}
            </InfoTile>
          )}
          {profile.bloodGroup && (
            <InfoTile label={p('personal.bloodGroup')}>{profile.bloodGroup}</InfoTile>
          )}
        </Group>

        <Group icon={Ruler} title={t('profile.groups.physical')}>
          {profile.heightCm && (
            <InfoTile label={p('physical.height')}>
              <span className="text-figure">{profile.heightCm}</span> cm
            </InfoTile>
          )}
          {profile.weightKg && (
            <InfoTile label={p('physical.weight')}>
              <span className="text-figure">{profile.weightKg}</span> kg
            </InfoTile>
          )}
        </Group>

        <Group icon={Phone} title={t('profile.groups.contact')}>
          {profile.contactPhone && (
            <InfoTile label={p('personal.contactPhone')}>
              <span className="text-figure">{profile.contactPhone}</span>
            </InfoTile>
          )}
          {location && <InfoTile label={p('location.city')}>{location}</InfoTile>}
        </Group>

        {emergency && (
          <Group icon={Contact} title={p('emergency.title')}>
            <InfoTile label={emergency} className="sm:col-span-2 xl:col-span-1 2xl:col-span-2">
              <span className="text-figure">{profile.emergencyPhone}</span>
            </InfoTile>
          </Group>
        )}
      </div>
    </section>
  )
}
