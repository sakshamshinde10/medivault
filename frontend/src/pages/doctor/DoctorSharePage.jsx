import { AlertTriangle, ArrowLeft, Eye, ShieldOff, TimerOff } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useGetDoctorShareQuery } from '@/features/doctor/doctorApi'
import { DocumentViewer } from '@/features/doctor/components/DocumentViewer'
import { formatDate, formatDateTime, formatMonthYear } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

function Unavailable({ code }) {
  const { t } = useTranslation('doctor')
  const revoked = code === 'REVOKED'
  return (
    <div className="mx-auto max-w-xl rounded-lg border border-line bg-surface">
      <EmptyState
        as="h1"
        icon={revoked ? ShieldOff : TimerOff}
        title={t(revoked ? 'unavailable.revokedTitle' : 'unavailable.expiredTitle')}
        description={t(revoked ? 'unavailable.revokedBody' : 'unavailable.expiredBody')}
        action={
          <Button asChild variant="secondary">
            <Link to="/doctor">{t('unavailable.back')}</Link>
          </Button>
        }
      />
    </div>
  )
}

export default function DoctorSharePage() {
  const { shareId } = useParams()
  const { t, i18n } = useTranslation('doctor')
  const [params, setParams] = useSearchParams()
  // Polls so a revocation shows up while the doctor has the page open.
  const { data, error, isLoading, refetch } = useGetDoctorShareQuery(shareId, {
    pollingInterval: 15000,
    refetchOnMountOrArgChange: true,
  })

  if (isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  if (error) {
    const code = error.data?.code
    if (code === 'REVOKED' || code === 'EXPIRED') return <Unavailable code={code} />
    return (
      <div className="rounded-lg border border-line bg-surface">
        <ErrorState onRetry={refetch} />
      </div>
    )
  }

  const selected = params.get('doc') ?? data.documents[0]?.id
  const lang = i18n.language

  return (
    <div>
      <Link
        to="/doctor"
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('share.back')}
      </Link>
      <header className="mt-1 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-h1">{data.patientName}</h1>
          <p className="mt-1 text-body text-muted">
            {t('share.until', { date: formatDateTime(data.expiresAt, lang) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="info">
            <Eye aria-hidden="true" />
            {t('share.readOnly')}
          </Badge>
          <StatusBadge status="active" />
        </div>
      </header>

      {data.flags && (data.flags.conflicts.length > 0 || data.flags.gaps.length > 0) && (
        <section
          aria-labelledby="flags-heading"
          className="mt-6 rounded-lg border border-warning-line bg-warning-bg p-5"
        >
          <h2 id="flags-heading" className="flex items-center gap-2 text-h4 text-warning-fg">
            <AlertTriangle className="size-4" aria-hidden="true" />
            {t('share.flagsTitle')}
          </h2>
          <p className="mt-1 text-body text-small">{t('share.flagsIntro')}</p>
          <ul className="mt-3 space-y-2 text-body">
            {data.flags.conflicts.map((c) => (
              <li key={c.id}>
                <strong>{t('share.conflict', { subject: c.subject })}</strong>{' '}
                {c.sides.map((s) => `${s.value} (${formatDate(s.date, lang)})`).join(' / ')}
              </li>
            ))}
            {data.flags.gaps.length > 0 && (
              <li>
                {t('share.gaps', {
                  months: data.flags.gaps.map((m) => formatMonthYear(`${m}-15`, lang)).join(', '),
                })}
              </li>
            )}
          </ul>
        </section>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[18rem_1fr]">
        <nav aria-label={t('share.documents')}>
          <h2 className="mb-2 text-eyebrow text-muted">{t('share.documents')}</h2>
          <ul className="space-y-2">
            {data.documents.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  aria-current={d.id === selected ? 'true' : undefined}
                  onClick={() => setParams({ doc: d.id }, { replace: true })}
                  className={cn(
                    'w-full rounded-md border px-4 py-3 text-left transition-colors',
                    d.id === selected
                      ? 'border-teal-600 bg-teal-50'
                      : 'border-line bg-surface hover:bg-subtle',
                  )}
                >
                  <span className="block text-body font-semibold text-ink">{d.title}</span>
                  <span className="block text-small text-muted">
                    {d.facility} · {formatDate(d.date, lang)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div>{selected && <DocumentViewer shareId={shareId} documentId={selected} />}</div>
      </div>
    </div>
  )
}
