import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardList,
  Contact,
  FlaskConical,
  Phone,
  Pill,
  Ruler,
  ShieldAlert,
  Stethoscope,
  Weight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  DiagnosisCard,
  MedicalCauseSection,
  MedicalDateBadge,
  SourceInformationBadge,
} from '@/components/medical/MedicalHighlights'
import { getTermContext } from '@/components/medical/medicalGlossary'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { SectionCard } from '@/components/shared/surfaces'
import { formatDate, formatNumber } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const positionIcon = { below: ArrowDown, above: ArrowUp, within: Check }
const Verification = ({ verified }) => <StatusBadge status={verified ? 'confirmed' : 'extracted'} />
const Empty = ({ children }) => <p className="text-body text-muted">{children}</p>

export function AllergiesSection({ items }) {
  const { t } = useTranslation('passport')
  return (
    <SectionCard
      id="p-allergies"
      icon={ShieldAlert}
      tone={items.length > 0 ? 'red' : 'navy'}
      title={t('allergies.title')}
      count={items.length}
      note={items.length > 0 ? 'Reported by you' : undefined}
    >
      {items.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-subtle/50 px-4 py-3">
          <Empty>{t('allergies.none')}</Empty>
          <Link to="/app/profile" className="text-small font-semibold text-teal-700 hover:underline print:hidden">
            Update in profile
          </Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => (
            <li
              key={a.id}
              className="rounded-xl border border-conflict-line/60 bg-conflict-bg/35 px-4 py-3.5"
            >
              <p className="text-h4 font-bold text-navy-900">{a.substance}</p>
              {a.reaction && (
                <p className="mt-0.5 text-small font-medium text-conflict-fg">
                  Reaction: {t(`reactions.${a.reaction}`, { defaultValue: a.reaction })}
                </p>
              )}
              <p className="mt-1.5 text-caption text-muted">{t('allergies.byYou')}</p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

export function MedicationsSection({ items }) {
  const { t } = useTranslation('passport')
  return (
    <SectionCard
      id="p-meds"
      icon={Pill}
      tone="teal"
      title={t('medications.title')}
      count={items.length}
    >
      {items.length === 0 ? (
        <Empty>{t('medications.none')}</Empty>
      ) : (
        <ul className="space-y-4">
          {items.map((m) => (
            <li key={m.name} className="rounded-lg border border-line">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle/50 px-4 py-2.5">
                <p className="text-h4 text-ink">{m.name}</p>
                {m.conflict && (
                  <span className="inline-flex items-center gap-1.5 text-small font-semibold text-warning-fg">
                    <AlertTriangle className="size-4" aria-hidden="true" />
                    {t('medications.differs')}
                  </span>
                )}
              </div>
              <ul
                className={cn(
                  'grid',
                  m.doses.length > 1 && 'sm:grid-cols-2 sm:divide-x sm:divide-line',
                )}
              >
                {m.doses.map((d) => (
                  <li key={d.documentId} className="px-4 py-3">
                    <p className="text-figure text-[1.375rem] leading-tight font-bold text-ink">
                      {d.value}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <MedicalDateBadge label="Date" date={d.date} />
                      <SourceInformationBadge
                        source={d.verified ? 'patientConfirmed' : 'aiExtracted'}
                        documentId={d.documentId}
                        documentTitle={d.title}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Verification verified={d.verified} />
                      {m.currentDocumentId === d.documentId && (
                        <span className="text-caption font-semibold text-success-fg">
                          {t('medications.current')}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {m.conflict && (
                <p className="border-t border-warning-line bg-warning-bg px-4 py-2.5 text-small text-warning-fg">
                  {t('medications.conflict')}{' '}
                  <Link to="/app/timeline" className="font-semibold underline print:hidden">
                    {t('medications.compare')}
                  </Link>
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

export function ConditionsSection({ items }) {
  const { t, i18n } = useTranslation('passport')
  const lang = i18n.language
  return (
    <SectionCard
      id="p-conditions"
      icon={Stethoscope}
      tone="blue"
      title={t('conditions.title')}
      count={items.length}
    >
      {items.length === 0 ? (
        <Empty>{t('conditions.none')}</Empty>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((c) => {
              const ctx = getTermContext(c.name)
              return (
                <DiagnosisCard
                  key={`${c.documentId}-${c.name}`}
                  diagnosis={c.name}
                  simpleExplanation={ctx?.simpleExplanation}
                  date={c.date}
                  dateLabel="Recorded on"
                  source={c.verified ? 'patientConfirmed' : 'aiExtracted'}
                  documentId={c.documentId}
                  documentTitle={c.title}
                />
              )
            })}
          </div>
          {(() => {
            const firstWithContext = items.find((c) => getTermContext(c.name))
            if (!firstWithContext) return null
            const ctx = getTermContext(firstWithContext.name)
            return (
              <MedicalCauseSection
                condition={firstWithContext.name}
                commonCauses={ctx.commonCauses}
                contributingFactors={ctx.contributingFactors}
                recordFindings={[
                  `Your records mention ${firstWithContext.name}${firstWithContext.date ? ` (dated ${formatDate(firstWithContext.date, lang)})` : ''}.`,
                ]}
                missingInfo={[
                  'The underlying cause has not been established in your uploaded records.',
                ]}
              />
            )
          })()}
        </div>
      )}
    </SectionCard>
  )
}

/** Where the value sits against the supplied range. A reading aid, never a diagnosis. */
function RangeBar({ value, low, high, tone }) {
  const min = low - (high - low) * 0.6
  const max = high + (high - low) * 0.6
  const pct = (n) => Math.min(100, Math.max(0, ((n - min) / (max - min)) * 100))
  return (
    <div className="relative mt-3 h-1.5 rounded-full bg-subtle" aria-hidden="true">
      <span
        className="absolute inset-y-0 rounded-full bg-teal-600/25"
        style={{ left: `${pct(low)}%`, width: `${pct(high) - pct(low)}%` }}
      />
      <span
        className={cn(
          'absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface shadow-xs',
          tone === 'ok' ? 'bg-teal-600' : 'bg-amber-500',
        )}
        style={{ left: `${pct(value)}%` }}
      />
    </div>
  )
}

export function LabsSection({ items }) {
  const { t, i18n } = useTranslation('passport')
  const { t: td } = useTranslation('documents')
  return (
    <SectionCard
      id="p-labs"
      icon={FlaskConical}
      tone="navy"
      title={t('labs.title')}
      count={items.length}
    >
      {items.length === 0 ? (
        <Empty>{t('labs.none')}</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((lab) => {
            const Icon = positionIcon[lab.position]
            const ok = lab.position === 'within'
            return (
              <li key={lab.key} className="rounded-lg border border-line px-4 py-3.5">
                <p className="text-small font-semibold text-muted">{td(`fields.${lab.key}`)}</p>
                <p className="mt-1 text-figure">
                  <span className="text-[1.75rem] leading-none font-bold tracking-tight text-ink">
                    {formatNumber(lab.latest.value, i18n.language, { maximumFractionDigits: 2 })}
                  </span>{' '}
                  <span className="text-small text-muted">{lab.unit}</span>
                </p>
                <RangeBar
                  value={lab.latest.value}
                  low={lab.reference.low}
                  high={lab.reference.high}
                  tone={ok ? 'ok' : 'warn'}
                />
                <p className="mt-2 text-figure text-caption text-muted">
                  {t('labs.reference', { ...lab.reference, unit: lab.unit })}
                </p>
                <p
                  className={cn(
                    'mt-1 inline-flex items-center gap-1 text-small font-semibold',
                    ok ? 'text-success-fg' : 'text-warning-fg',
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {t(`labs.position.${lab.position}`)}
                </p>
                <p className="text-caption text-muted">
                  {t('labs.measured', { date: formatDate(lab.latest.date, i18n.language) })}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}

/** Surgeries and hospitalisations come from the patient's own profile, so they say so. */
export function HistorySection({ id, icon, title, items = [], none }) {
  const { t } = useTranslation('passport')
  return (
    <SectionCard
      id={id}
      icon={icon}
      tone="navy"
      title={title}
      count={items.length}
      note={t('profile.selfReportedShort')}
    >
      {items.length === 0 ? (
        <Empty>{none}</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((x) => (
            <li key={x} className="py-2.5 text-body font-semibold text-navy-900">
              {x}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

/** Emergency contact details from the patient's profile. */
export function EmergencyContactSection({ profile }) {
  const { t } = useTranslation('profile')
  const hasContact = Boolean(profile?.emergencyName || profile?.emergencyPhone)
  const rel = profile?.emergencyRelationship
    ? t(`emergency.relationships.${profile.emergencyRelationship}`, {
        defaultValue: profile.emergencyRelationship,
      })
    : null

  return (
    <SectionCard
      id="p-emergency"
      icon={Contact}
      tone="teal"
      title={t('emergency.title')}
      note="Self-reported"
      action={
        <Link
          to="/app/profile"
          className="text-small font-semibold text-teal-700 hover:underline print:hidden"
        >
          Edit
        </Link>
      }
    >
      {!hasContact ? (
        <Empty>
          No emergency contact recorded yet. Add one in your profile so clinicians know who to reach
          in an emergency.
        </Empty>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-600/20 bg-teal-50/50 px-5 py-4">
          <div className="min-w-0">
            <p className="text-caption font-semibold tracking-wider text-teal-800 uppercase">
              {rel || 'Primary Contact'}
            </p>
            <p className="mt-0.5 text-h3 font-bold text-navy-900">
              {profile.emergencyName || 'Unnamed contact'}
            </p>
          </div>
          {profile.emergencyPhone && (
            <a
              href={`tel:${profile.emergencyPhone}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-teal-600/30 bg-surface px-4 text-body font-bold text-teal-800 shadow-xs transition-colors hover:bg-teal-50"
            >
              <Phone className="size-4 shrink-0" aria-hidden="true" />
              <span className="text-figure">{profile.emergencyPhone}</span>
            </a>
          )}
        </div>
      )}
    </SectionCard>
  )
}

/** Additional self-reported medical history, physical measurements, and preferences. */
export function OtherHistorySection({ profile }) {
  const selfConditions = profile?.conditions ?? []
  const selfMedications = profile?.medications ?? []
  const accessibility = profile?.accessibility ?? []
  const hasMeasurements = Boolean(profile?.heightCm || profile?.weightKg)
  const hasAny =
    hasMeasurements ||
    selfConditions.length > 0 ||
    selfMedications.length > 0 ||
    accessibility.length > 0

  return (
    <SectionCard
      id="p-other-history"
      icon={ClipboardList}
      tone="navy"
      title="Other Medical History"
      note="Self-reported profile information"
      action={
        <Link
          to="/app/profile"
          className="text-small font-semibold text-teal-700 hover:underline print:hidden"
        >
          Manage in profile
        </Link>
      }
    >
      {!hasAny ? (
        <Empty>
          No additional medical history or measurements recorded. You can add height, weight,
          self-reported conditions, or accessibility needs in your profile.
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {hasMeasurements && (
            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <p className="text-caption font-bold tracking-wider text-muted uppercase">
                Body Measurements
              </p>
              <div className="mt-2.5 flex flex-wrap gap-4">
                {profile.heightCm && (
                  <p className="inline-flex items-center gap-1.5 text-body font-bold text-navy-900">
                    <Ruler className="size-4 text-teal-700" aria-hidden="true" />
                    <span className="text-figure">{profile.heightCm}</span> cm
                  </p>
                )}
                {profile.weightKg && (
                  <p className="inline-flex items-center gap-1.5 text-body font-bold text-navy-900">
                    <Weight className="size-4 text-teal-700" aria-hidden="true" />
                    <span className="text-figure">{profile.weightKg}</span> kg
                  </p>
                )}
              </div>
            </div>
          )}

          {selfConditions.length > 0 && (
            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <p className="text-caption font-bold tracking-wider text-muted uppercase">
                Self-Reported Conditions
              </p>
              <ul className="mt-2 space-y-1 text-small font-semibold text-navy-900">
                {selfConditions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {selfMedications.length > 0 && (
            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <p className="text-caption font-bold tracking-wider text-muted uppercase">
                Self-Reported Medicines
              </p>
              <ul className="mt-2 space-y-1 text-small font-semibold text-navy-900">
                {selfMedications.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {accessibility.length > 0 && (
            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <p className="text-caption font-bold tracking-wider text-muted uppercase">
                Accessibility & Care Notes
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {accessibility.map((a) => (
                  <li
                    key={a}
                    className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-caption font-medium text-ink"
                  >
                    {a}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  )
}
