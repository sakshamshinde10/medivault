import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  FlaskConical,
  Pill,
  ShieldAlert,
  Stethoscope,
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
      tone="red"
      title={t('allergies.title')}
      count={items.length}
    >
      {items.length === 0 ? (
        <Empty>{t('allergies.none')}</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {items.map((a) => (
            <li
              key={a.id}
              className="rounded-lg border border-conflict-line bg-conflict-bg/50 px-4 py-3"
            >
              <p className="text-h4 text-ink">{a.substance}</p>
              <p className="text-body text-small">
                {t(`reactions.${a.reaction}`, { defaultValue: a.reaction })}
              </p>
              <p className="mt-1 text-caption text-muted">{t('allergies.byYou')}</p>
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
export function HistorySection({ id, icon, title, items, none }) {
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
        <ul className="space-y-2">
          {items.map((x) => (
            <li key={x} className="text-body font-semibold text-ink">
              {x}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}
