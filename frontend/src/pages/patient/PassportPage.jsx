import { AlertTriangle, ArrowDown, ArrowUp, Check, Printer, Share2, ShieldPlus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useGetPassportQuery } from '@/features/health/healthApi'
import { ProfileSummary } from '@/features/profile/components/ProfileSummary'
import { formatDate, formatDateTime, formatNumber } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const positionIcon = { below: ArrowDown, above: ArrowUp, within: Check }

function Section({ id, title, children }) {
  return (
    <section
      aria-labelledby={id}
      className="break-inside-avoid border-t border-line py-6 first:border-t-0"
    >
      <h2 id={id} className="text-eyebrow text-muted">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}

const Verification = ({ verified }) => <StatusBadge status={verified ? 'confirmed' : 'extracted'} />

function Allergies({ items }) {
  const { t } = useTranslation('passport')
  if (items.length === 0) return <p className="text-body text-muted">{t('allergies.none')}</p>
  return (
    <ul className="space-y-2">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-h4 text-ink">{a.substance}</span>
          <span className="text-body text-muted">{t(`reactions.${a.reaction}`)}</span>
          <Badge tone="neutral">{t('allergies.byYou')}</Badge>
        </li>
      ))}
    </ul>
  )
}

function Medications({ items }) {
  const { t, i18n } = useTranslation('passport')
  if (items.length === 0) return <p className="text-body text-muted">{t('medications.none')}</p>
  return (
    <ul className="space-y-5">
      {items.map((m) => (
        <li key={m.name}>
          <p className="text-h4 text-ink">{m.name}</p>
          {m.conflict && (
            <p className="mt-1 flex items-start gap-1.5 text-small text-conflict-fg">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                {t('medications.conflict')}{' '}
                <Link to="/app/timeline" className="font-semibold underline print:hidden">
                  {t('medications.compare')}
                </Link>
              </span>
            </p>
          )}
          <ul className="mt-2 divide-y divide-line">
            {m.doses.map((d) => (
              <li key={d.documentId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="w-20 text-figure text-body font-semibold text-ink">{d.value}</span>
                <span className="min-w-0 flex-1 basis-40 text-small text-muted">
                  {d.title} · {formatDate(d.date, i18n.language)}
                  {m.currentDocumentId === d.documentId && (
                    <strong className="ml-2 text-success-fg">{t('medications.current')}</strong>
                  )}
                </span>
                <Verification verified={d.verified} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

function Conditions({ items }) {
  const { t, i18n } = useTranslation('passport')
  if (items.length === 0) return <p className="text-body text-muted">{t('conditions.none')}</p>
  return (
    <ul className="divide-y divide-line">
      {items.map((c) => (
        <li
          key={`${c.documentId}-${c.name}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
        >
          <span className="min-w-0 flex-1 basis-40 text-body font-semibold text-ink">{c.name}</span>
          <span className="text-small text-muted">
            {c.title} · {formatDate(c.date, i18n.language)}
          </span>
          <Verification verified={c.verified} />
        </li>
      ))}
    </ul>
  )
}

function Labs({ items }) {
  const { t, i18n } = useTranslation('passport')
  const { t: td } = useTranslation('documents')
  if (items.length === 0) return <p className="text-body text-muted">{t('labs.none')}</p>
  return (
    <ul className="divide-y divide-line">
      {items.map((lab) => {
        const Icon = positionIcon[lab.position]
        return (
          <li key={lab.key} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[1fr_auto]">
            <div>
              <p className="text-body font-semibold text-ink">{td(`fields.${lab.key}`)}</p>
              <p className="text-small text-muted">
                {t('labs.measured', { date: formatDate(lab.latest.date, i18n.language) })} ·{' '}
                {t('labs.reference', { ...lab.reference, unit: lab.unit })}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-figure text-h4 text-ink">
                {formatNumber(lab.latest.value, i18n.language, { maximumFractionDigits: 2 })}{' '}
                <span className="text-small font-normal text-muted">{lab.unit}</span>
              </p>
              <p
                className={cn(
                  'inline-flex items-center gap-1 text-small font-semibold',
                  lab.position === 'within' ? 'text-success-fg' : 'text-warning-fg',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {t(`labs.position.${lab.position}`)}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export default function PassportPage() {
  const { t, i18n } = useTranslation('passport')
  const { data, isLoading, isError, refetch } = useGetPassportQuery()

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-h1">{t('heading')}</h1>
          <p className="mt-1 max-w-2xl text-body-lg text-muted">{t('subtitle')}</p>
        </div>
        {data && data.documentCount > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link to="/app/share">
                <Share2 aria-hidden="true" />
                {t('share')}
              </Link>
            </Button>
            <Button onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              {t('print')}
            </Button>
          </div>
        )}
      </header>

      <div className="mt-8">
        {data?.profile && <ProfileSummary profile={data.profile} />}
        {isLoading && <Skeleton className="h-[32rem] w-full" aria-busy="true" />}
        {isError && (
          <div className="rounded-lg border border-line bg-surface">
            <ErrorState onRetry={refetch} />
          </div>
        )}
        {data && data.documentCount === 0 && (
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState
              icon={ShieldPlus}
              title={t('empty.title')}
              description={t('empty.body')}
              action={
                <Button asChild>
                  <Link to="/app/documents">{t('empty.action')}</Link>
                </Button>
              }
            />
          </div>
        )}

        {data && data.documentCount > 0 && (
          <article
            aria-label={t('heading')}
            className="mx-auto max-w-3xl rounded-lg border border-line bg-surface px-6 py-8 md:px-10 print:max-w-none print:border-0 print:p-0"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-6">
              <div>
                <p className="text-eyebrow text-teal-700">{t('printTitle')}</p>
                <p className="mt-1 text-h2 text-ink">{data.patient.name}</p>
                <p className="text-small text-muted">
                  {t('generated', { date: formatDateTime(data.generatedAt, i18n.language) })}
                </p>
              </div>
              {data.openFlags > 0 && (
                <Badge tone="conflict">
                  <AlertTriangle aria-hidden="true" />
                  {t('openFlags', { count: data.openFlags })}
                </Badge>
              )}
            </div>

            <Section id="p-allergies" title={t('allergies.title')}>
              <Allergies items={data.allergies} />
            </Section>
            <Section id="p-meds" title={t('medications.title')}>
              <Medications items={data.medications} />
            </Section>
            <Section id="p-conditions" title={t('conditions.title')}>
              <Conditions items={data.conditions} />
            </Section>
            <Section id="p-labs" title={t('labs.title')}>
              <Labs items={data.labs} />
            </Section>

            <p className="border-t border-line pt-5 text-caption text-muted">{t('disclaimer')}</p>
          </article>
        )}
      </div>
    </div>
  )
}
