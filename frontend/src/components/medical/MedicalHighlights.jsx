import { useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Info,
  Pill,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatDate, formatRelative } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

/*
 * Consistent medical visual language across Patient & Doctor panels:
 *   Navy          -> Patient identity and primary information
 *   Teal          -> Confirmed / doctor-recorded information & positive actions
 *   Muted amber   -> Information requiring review / AI-extracted unconfirmed
 *   Muted red     -> Documented safety concerns, allergies or conflicts
 *   Neutral grey  -> Secondary metadata & unavailable details
 */

const SOURCE_META = {
  doctorEntered: {
    label: 'Doctor-recorded',
    tone: 'border-teal-600/30 bg-teal-50 text-teal-800',
    icon: Stethoscope,
  },
  patientConfirmed: {
    label: 'Patient-confirmed',
    tone: 'border-teal-600/30 bg-teal-50 text-teal-800',
    icon: ShieldCheck,
  },
  patientEdited: {
    label: 'Patient-edited',
    tone: 'border-teal-600/30 bg-teal-50 text-teal-800',
    icon: ShieldCheck,
  },
  patientReported: {
    label: 'Patient-reported',
    tone: 'border-line-strong bg-subtle text-navy-900',
    icon: UserRound,
  },
  aiExtracted: {
    label: 'AI-extracted · Unconfirmed',
    tone: 'border-warning-line bg-warning-bg text-warning-fg',
    icon: AlertTriangle,
  },
  conflict: {
    label: 'Records disagree',
    tone: 'border-conflict-line bg-conflict-bg text-conflict-fg',
    icon: ShieldAlert,
  },
}

/** Clear provenance label with optional clickable source link and page/line reference. */
export function SourceInformationBadge({
  source = 'aiExtracted',
  doctorName,
  documentId,
  documentTitle,
  page,
  lineRange,
  className,
}) {
  const meta = SOURCE_META[source] ?? SOURCE_META.aiExtracted
  const Icon = meta.icon
  const loc = page != null ? `p. ${page}` : lineRange || null

  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5 text-caption', className)}>
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold',
          meta.tone,
        )}
      >
        <Icon className="size-3 shrink-0" aria-hidden="true" />
        {meta.label}
      </span>
      {doctorName && <span className="font-medium text-ink">{doctorName}</span>}
      {documentId ? (
        <Link
          to={`/app/documents/${documentId}`}
          className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
        >
          <FileText className="size-3 shrink-0" aria-hidden="true" />
          {[documentTitle, loc].filter(Boolean).join(' · ') || 'Open source'}
        </Link>
      ) : (
        (documentTitle || loc) && (
          <span className="text-muted">{[documentTitle, loc].filter(Boolean).join(' · ')}</span>
        )
      )}
    </span>
  )
}

/** Prominent medical date indicator with calendar icon, clear label, and optional relative time. */
export function MedicalDateBadge({
  label,
  date,
  showRelative = false,
  uncertain = false,
  tone = 'neutral',
  className,
}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const formatted = date ? formatDate(date, lang) : null
  const relative = date && showRelative ? formatRelative(date, lang) : null

  const toneClass = {
    navy: 'border-navy-900/20 bg-navy-900/5 text-navy-900',
    teal: 'border-teal-600/25 bg-teal-50 text-teal-900',
    amber: 'border-warning-line bg-warning-bg text-warning-fg',
    neutral: 'border-line bg-subtle/80 text-ink',
  }[tone]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-caption',
        uncertain ? 'border-warning-line bg-warning-bg text-warning-fg' : toneClass,
        className,
      )}
    >
      <Calendar className="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
      <span className="font-medium opacity-80">{label}:</span>
      <span className="text-figure font-bold">
        {formatted ?? 'Date not available'}
      </span>
      {relative && <span className="opacity-75">({relative})</span>}
      {uncertain && formatted && <span className="font-semibold">· Needs review</span>}
    </span>
  )
}

/** Prominent Allergy indicator (muted red only for documented allergies). */
export function AllergyIndicator({ allergies = [], emptyLabel = 'No allergies recorded', className }) {
  if (!allergies?.length) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-1 text-caption font-medium text-muted',
          className,
        )}
      >
        <Info className="size-3.5 shrink-0" aria-hidden="true" />
        {emptyLabel}
      </span>
    )
  }
  return (
    <div
      role="note"
      className={cn(
        'flex flex-wrap items-center gap-1.5 rounded-md border border-conflict-line bg-conflict-bg px-3 py-1.5 text-caption text-conflict-fg',
        className,
      )}
    >
      <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="font-bold">Allergies:</span>
      <span className="font-semibold">
        {allergies.map((a) => (typeof a === 'string' ? a : a.substance || a.name)).join(', ')}
      </span>
    </div>
  )
}

/** Distinct, prominent Patient Identity Header used across Doctor & Patient panels. */
export function PatientIdentityHeader({
  name,
  patientCode,
  age,
  gender,
  bloodGroup,
  dateLabel,
  date,
  primaryDiagnosis,
  allergies,
  currentMedications,
  actions,
  variant = 'light',
  className,
}) {
  const [copied, setCopied] = useState(false)
  const initials = String(name ?? 'P')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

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

  const dark = variant === 'dark'

  return (
    <section
      aria-label="Patient identity"
      className={cn(
        'rounded-xl border p-5 shadow-card',
        dark
          ? 'border-white/10 bg-navy-900 text-white'
          : 'border-navy-900/15 bg-surface text-ink',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <span
            aria-hidden="true"
            className={cn(
              'grid size-12 shrink-0 place-items-center rounded-xl text-lg font-bold tracking-tight',
              dark ? 'bg-teal-600 text-white' : 'bg-navy-900 text-white',
            )}
          >
            {initials}
          </span>
          <div className="min-w-0">
            <p
              className={cn(
                'text-caption font-semibold tracking-wide uppercase',
                dark ? 'text-teal-200' : 'text-muted',
              )}
            >
              Patient
            </p>
            <h2
              className={cn(
                'truncate text-h2 leading-tight font-bold',
                dark ? '!text-white' : 'text-navy-900',
              )}
            >
              {name || 'Unnamed Patient'}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-small">
              {patientCode && (
                <button
                  type="button"
                  onClick={copyId}
                  title="Copy MediVault Patient ID"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-caption font-bold transition-colors',
                    dark
                      ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                      : 'border-navy-900/20 bg-navy-900/5 text-navy-900 hover:bg-navy-900/10',
                  )}
                >
                  {patientCode}
                  {copied ? (
                    <Check className="size-3 text-teal-400" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3 opacity-75" aria-hidden="true" />
                  )}
                </button>
              )}
              {age != null && (
                <span className={dark ? 'text-white/80' : 'text-body'}>{age} yrs</span>
              )}
              {gender && (
                <span className={cn('capitalize', dark ? 'text-white/80' : 'text-body')}>
                  · {gender}
                </span>
              )}
              {bloodGroup && (
                <span
                  className={cn(
                    'rounded-md border px-1.5 py-0.5 text-caption font-bold',
                    dark
                      ? 'border-white/25 bg-white/10 text-white'
                      : 'border-line-strong bg-subtle text-navy-900',
                  )}
                >
                  {bloodGroup}
                </span>
              )}
            </div>
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>

      {(date || primaryDiagnosis || allergies?.length > 0 || currentMedications?.length > 0) && (
        <div
          className={cn(
            'mt-4 flex flex-wrap items-center gap-2.5 border-t pt-3.5',
            dark ? 'border-white/15' : 'border-line',
          )}
        >
          {date && (
            <MedicalDateBadge
              label={dateLabel || 'Date'}
              date={date}
              showRelative
              tone={dark ? 'teal' : 'navy'}
            />
          )}
          {primaryDiagnosis && <PrimaryDiagnosisBadge diagnosis={primaryDiagnosis} />}
          {allergies !== undefined && <AllergyIndicator allergies={allergies} />}
          {currentMedications?.length > 0 && (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-caption',
                dark
                  ? 'border-white/20 bg-white/10 text-white'
                  : 'border-line bg-subtle text-ink',
              )}
            >
              <Pill className="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
              <span className="font-semibold">Current meds:</span>
              <span className="max-w-56 truncate">
                {currentMedications.map((m) => (typeof m === 'string' ? m : m.name)).join(', ')}
              </span>
            </span>
          )}
        </div>
      )}
    </section>
  )
}

/** Compact restrained primary diagnosis highlight badge. */
export function PrimaryDiagnosisBadge({ diagnosis, label = 'Primary Diagnosis', className }) {
  if (!diagnosis) return null
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border border-navy-900/20 bg-navy-900/5 px-2.5 py-1 text-caption text-navy-900',
        className,
      )}
    >
      <Stethoscope className="size-3.5 shrink-0 text-teal-700" aria-hidden="true" />
      <span className="font-medium text-muted">{label}:</span>
      <span className="font-bold">{diagnosis}</span>
    </span>
  )
}

/** Structured Diagnosis Card with plain-language context, date, doctor, and verification source. */
export function DiagnosisCard({
  diagnosis,
  secondary = [],
  simpleExplanation,
  date,
  dateLabel = 'Recorded on',
  doctorName,
  source = 'doctorEntered',
  documentId,
  documentTitle,
  className,
}) {
  if (!diagnosis) return null
  const confirmed = source === 'doctorEntered' || source === 'patientConfirmed' || source === 'patientEdited'

  return (
    <article
      className={cn(
        'rounded-xl border p-5 shadow-card',
        confirmed
          ? 'border-navy-900/15 bg-tint-navy'
          : 'border-warning-line bg-warning-bg/50',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-caption font-semibold tracking-wide text-muted uppercase">
            Primary Diagnosis
          </p>
          <h3 className="mt-0.5 text-h3 font-bold text-navy-900">{diagnosis}</h3>
        </div>
        {date && (
          <MedicalDateBadge
            label={dateLabel}
            date={date}
            tone={confirmed ? 'teal' : 'amber'}
          />
        )}
      </div>

      {simpleExplanation && (
        <div className="mt-3 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-small">
          <p className="font-semibold text-navy-900">
            Medical term: <span className="font-normal text-body">{diagnosis}</span>
          </p>
          <p className="mt-1 text-body">
            <strong className="font-semibold text-navy-900">Simple explanation:</strong>{' '}
            {simpleExplanation}
          </p>
        </div>
      )}

      {secondary.length > 0 && (
        <div className="mt-3">
          <p className="text-caption font-semibold text-muted uppercase">Secondary / Other</p>
          <p className="mt-0.5 text-small font-medium text-ink">{secondary.join(', ')}</p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="text-caption font-semibold text-muted">Source:</span>
        <SourceInformationBadge
          source={source}
          doctorName={doctorName}
          documentId={documentId}
          documentTitle={documentTitle}
        />
      </div>
    </article>
  )
}

/**
 * Careful, non-diagnostic "Possible Causes & Contributing Factors" section.
 * Explicitly separates documented patient-record findings from general associations and missing info.
 */
export function MedicalCauseSection({
  condition,
  commonCauses = [],
  contributingFactors = [],
  recordFindings = [],
  missingInfo = [],
  establishedCause = null,
  className,
}) {
  if (!condition) return null
  return (
    <section
      aria-label="Possible Causes and Contributing Factors"
      className={cn('rounded-xl border border-line bg-surface p-5 shadow-card', className)}
    >
      <h3 className="text-h4 font-bold text-navy-900">Possible Causes & Contributing Factors</h3>
      <p className="mt-1 text-small text-muted">
        {establishedCause
          ? `Documented cause for ${condition}: ${establishedCause}`
          : `The specific cause of ${condition} has not been established in your records. Below separates general medical associations from what is actually recorded.`}
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-line bg-subtle/50 p-3.5">
          <p className="text-caption font-bold tracking-wide text-navy-900 uppercase">
            General Information (Not Patient-Specific)
          </p>
          {commonCauses.length > 0 && (
            <div className="mt-2">
              <p className="text-small font-semibold text-ink">Commonly associated with:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-small text-body">
                {commonCauses.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {contributingFactors.length > 0 && (
            <div className="mt-2">
              <p className="text-small font-semibold text-ink">Possible contributing factors:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-small text-body">
                {contributingFactors.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          {commonCauses.length === 0 && contributingFactors.length === 0 && (
            <p className="mt-2 text-small text-muted">
              No general cause summary is available for this entry. Ask your doctor to explain
              possible causes in the context of your full history.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-line bg-subtle/50 p-3.5">
          <p className="text-caption font-bold tracking-wide text-navy-900 uppercase">
            Your Records & Missing Details
          </p>
          {recordFindings.length > 0 ? (
            <div className="mt-2">
              <p className="text-small font-semibold text-ink">Your records mention:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-small text-body">
                {recordFindings.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-2 text-small text-muted">
              This information is not available in your records.
            </p>
          )}
          {missingInfo.length > 0 && (
            <div className="mt-2">
              <p className="text-small font-semibold text-warning-fg">Not available / missing:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-small text-muted">
                {missingInfo.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/** Compact clinical history overview block for doctor & patient views. */
export function ClinicalHistorySummary({
  conditions = [],
  medications = [],
  hospitalisations = [],
  className,
}) {
  return (
    <section
      aria-label="Clinical History Summary"
      className={cn('grid gap-4 rounded-xl border border-line bg-surface p-5 shadow-card md:grid-cols-3', className)}
    >
      <div>
        <p className="text-caption font-bold tracking-wide text-muted uppercase">Conditions</p>
        {conditions.length > 0 ? (
          <ul className="mt-1.5 space-y-1 text-small font-medium text-ink">
            {conditions.slice(0, 5).map((c, i) => (
              <li key={i} className="truncate">
                {typeof c === 'string' ? c : c.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-small text-muted">None recorded</p>
        )}
      </div>
      <div>
        <p className="text-caption font-bold tracking-wide text-muted uppercase">Medications</p>
        {medications.length > 0 ? (
          <ul className="mt-1.5 space-y-1 text-small font-medium text-ink">
            {medications.slice(0, 5).map((m, i) => (
              <li key={i} className="truncate">
                {typeof m === 'string' ? m : m.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-small text-muted">None recorded</p>
        )}
      </div>
      <div>
        <p className="text-caption font-bold tracking-wide text-muted uppercase">Hospitalisations</p>
        {hospitalisations.length > 0 ? (
          <ul className="mt-1.5 space-y-1 text-small font-medium text-ink">
            {hospitalisations.slice(0, 5).map((h, i) => (
              <li key={i} className="truncate">
                {typeof h === 'string' ? h : h.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 text-small text-muted">None recorded</p>
        )}
      </div>
    </section>
  )
}

/** Compact medicine summary list with strength, dose, frequency, duration, and conflict flag. */
export function MedicineSummary({ medicines = [], emptyLabel = 'No medicines recorded', className }) {
  if (!medicines?.length) {
    return <p className={cn('text-small text-muted', className)}>{emptyLabel}</p>
  }
  return (
    <ul className={cn('divide-y divide-line text-small', className)}>
      {medicines.map((m, i) => (
        <li key={m.id ?? `${m.name}-${i}`} className="flex flex-wrap items-start justify-between gap-2 py-2">
          <div className="min-w-0">
            <p className="font-semibold text-ink">
              {[m.name, m.strength, m.form].filter(Boolean).join(' ')}
            </p>
            <p className="text-muted">
              {[m.dose, m.route, m.frequency, m.duration].filter(Boolean).join(' · ')}
            </p>
            {m.instructions && <p className="text-caption text-muted">{m.instructions}</p>}
          </div>
          {m.conflict ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-conflict-line bg-conflict-bg px-2 py-0.5 text-caption font-semibold text-conflict-fg">
              <AlertTriangle className="size-3" aria-hidden="true" />
              Conflict
            </span>
          ) : (
            m.verified && (
              <span className="inline-flex items-center gap-1 rounded-full border border-teal-600/30 bg-teal-50 px-2 py-0.5 text-caption font-semibold text-teal-800">
                <CheckCircle2 className="size-3" aria-hidden="true" />
                Confirmed
              </span>
            )
          )}
        </li>
      ))}
    </ul>
  )
}
