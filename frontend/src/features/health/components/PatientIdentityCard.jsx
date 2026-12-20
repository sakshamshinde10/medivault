import { useState } from 'react'
import {
  Check,
  Copy,
  Droplets,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  ShieldPlus,
  UserRound,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date/format'
import { ageYears } from '@/lib/validation/profile'

const initialsOf = (name = '') =>
  String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'MV'

function IdField({ label, value, icon: Icon, mono = false, className = '' }) {
  return (
    <div className={className}>
      <dt className="flex items-center gap-1 text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">
        {Icon && <Icon className="size-3 shrink-0 text-teal-700" aria-hidden="true" />}
        {label}
      </dt>
      <dd
        className={`mt-0.5 text-small font-semibold text-navy-900 ${mono ? 'font-mono text-figure tracking-wide' : ''}`}
      >
        {value || <span className="font-normal text-muted italic">Not provided</span>}
      </dd>
    </div>
  )
}

/**
 * Original MediVault Digital Patient Identity Card.
 * Inspired by the clean, scannable hierarchy of modern identity cards — never a replica of any
 * government ID. The optional QR encodes ONLY the non-sensitive patientCode for identification;
 * it never grants access to uploaded medical records.
 */
export function PatientIdentityCard({ patient, profile, photoUrl }) {
  const { t, i18n } = useTranslation(['passport', 'profile'])
  const lang = i18n.language
  const p = (key, opts) => t(key, { ns: 'profile', ...opts })
  const [copied, setCopied] = useState(false)

  const fullName = profile?.fullName || patient?.name || 'MediVault Patient'
  const patientCode = patient?.patientCode || null
  const age = profile?.dateOfBirth ? ageYears(profile.dateOfBirth) : null
  const dobText = profile?.dateOfBirth
    ? `${formatDate(profile.dateOfBirth, lang)}${age != null ? ` (${age} yrs)` : ''}`
    : null
  const genderText = profile?.gender
    ? p(`personal.genders.${profile.gender}`, { defaultValue: profile.gender })
    : null
  const locationParts = [
    profile?.address,
    [profile?.city, profile?.state].filter(Boolean).join(', '),
    profile?.pinCode,
  ].filter(Boolean)
  const addressText = locationParts.length > 0 ? locationParts.join(' · ') : null
  const verified = Boolean(profile?.completedAt)

  const copyId = async () => {
    if (!patientCode) return
    try {
      await navigator.clipboard.writeText(patientCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-labelledby="mv-id-card-title"
      className="relative overflow-hidden rounded-2xl border border-navy-900/15 bg-surface shadow-raised"
    >
      {/* Top MediVault Identity Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-teal-500 bg-gradient-to-r from-navy-900 via-navy-800 to-navy-900 px-5 py-3 text-white sm:px-6">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/35"
          >
            <ShieldPlus className="size-4" />
          </span>
          <div>
            <p
              id="mv-id-card-title"
              className="text-small leading-tight font-bold tracking-wide text-white"
            >
              MediVault Health Identity
            </p>
            <p className="text-[0.6875rem] tracking-wider text-teal-200/90 uppercase">
              Digital Patient Card
            </p>
          </div>
        </div>

        <span
          className={
            verified
              ? 'inline-flex items-center gap-1.5 rounded-full border border-teal-300/40 bg-teal-500/20 px-3 py-1 text-caption font-semibold text-teal-100'
              : 'inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-caption font-semibold text-white/85'
          }
        >
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          {verified ? 'Profile verified' : 'Profile incomplete'}
        </span>
      </div>

      {/* Card Body */}
      <div className="relative p-5 sm:p-6 md:p-7">
        {/* Subtle decorative rings */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -bottom-24 size-64 rounded-full border border-teal-600/10"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -bottom-12 size-40 rounded-full border border-navy-900/5"
        />

        <div className="relative grid gap-6 md:grid-cols-[auto_1fr] lg:grid-cols-[auto_1fr_auto] lg:items-center">
          {/* Avatar / Photo + Blood Group Badge */}
          <div className="flex flex-row items-center gap-4 md:flex-col md:items-center md:gap-3">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={fullName}
                className="size-24 rounded-2xl border-2 border-navy-900/10 object-cover shadow-card sm:size-28"
              />
            ) : (
              <div
                aria-hidden="true"
                className="relative grid size-24 place-items-center rounded-2xl bg-gradient-to-br from-navy-900 to-navy-800 text-3xl font-bold tracking-tight text-white shadow-card ring-1 ring-teal-500/25 sm:size-28"
              >
                {initialsOf(fullName)}
                <span className="absolute -right-1.5 -bottom-1.5 grid size-7 place-items-center rounded-full border-2 border-surface bg-teal-600 text-white">
                  <UserRound className="size-3.5" />
                </span>
              </div>
            )}

            <div className="flex flex-col items-start gap-1.5 md:items-center">
              {profile?.bloodGroup ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-conflict-line/70 bg-conflict-bg px-3 py-1 text-caption font-bold text-conflict-fg">
                  <Droplets className="size-3.5" aria-hidden="true" />
                  {profile.bloodGroup}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-subtle px-2.5 py-0.5 text-caption font-medium text-muted">
                  Blood group not set
                </span>
              )}
            </div>
          </div>

          {/* Core Identity Fields */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3.5">
              <div className="min-w-0">
                <p className="text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">
                  Patient Full Name
                </p>
                <h2 className="mt-0.5 truncate text-h2 leading-tight font-bold text-navy-900">
                  {fullName}
                </h2>
              </div>

              {patientCode && (
                <button
                  type="button"
                  onClick={copyId}
                  title="Copy MediVault Patient ID"
                  className="inline-flex items-center gap-2 rounded-lg border border-teal-600/30 bg-teal-50/80 px-3 py-1.5 transition-colors hover:bg-teal-100/70"
                >
                  <span className="text-left">
                    <span className="block text-[0.625rem] font-semibold tracking-wider text-teal-800 uppercase">
                      MediVault Patient ID
                    </span>
                    <span className="block font-mono text-small font-bold tracking-wider text-navy-900">
                      {patientCode}
                    </span>
                  </span>
                  {copied ? (
                    <Check className="size-4 shrink-0 text-teal-700" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4 shrink-0 text-teal-700/80" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <dl className="mt-4 grid gap-x-6 gap-y-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <IdField label="Date of Birth / Age" value={dobText} />
              <IdField label="Gender" value={genderText} />
              <IdField label="Blood Group" value={profile?.bloodGroup} icon={Droplets} />
              <IdField
                label="Contact Number"
                value={profile?.contactPhone}
                icon={Phone}
                mono
              />
              <IdField
                label="City / Address"
                value={addressText}
                icon={MapPin}
                className="sm:col-span-2"
              />
            </dl>
          </div>

          {/* Secure Identification QR Code (ID only — no records exposed) */}
          {patientCode && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-subtle/60 p-3.5 lg:min-w-[9.5rem]">
              <div className="rounded-lg border border-line bg-white p-2 shadow-xs">
                <QRCodeSVG
                  value={patientCode}
                  size={104}
                  level="M"
                  fgColor="#0f1f3d"
                  bgColor="#ffffff"
                  aria-label={`MediVault Patient ID QR code for ${patientCode}`}
                />
              </div>
              <p className="mt-2 font-mono text-[0.6875rem] font-bold tracking-wider text-navy-900">
                {patientCode}
              </p>
              <p className="mt-0.5 max-w-[9.5rem] text-center text-[0.625rem] leading-tight text-muted">
                ID only · Grants no record access
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-subtle/50 px-5 py-2.5 text-caption text-muted sm:px-6">
        <p>
          {verified
            ? `Personal details last updated ${formatDate(profile.updatedAt, lang)} · Self-reported by patient`
            : 'Complete your profile to verify your identity card details.'}
        </p>
        <Link
          to="/app/profile"
          className="inline-flex items-center gap-1.5 font-semibold text-teal-700 hover:underline print:hidden"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          {verified ? 'Edit profile' : 'Complete profile'}
        </Link>
      </div>
    </section>
  )
}
