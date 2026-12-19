import { useRef } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CalendarOff,
  ClipboardCheck,
  FileUp,
  MessageSquareText,
  Share2,
  Upload,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import { DocumentRow } from '@/features/documents/components/DocumentRow'
import { LabChart } from '@/features/health/components/LabChart'
import { useGetDashboardQuery } from '@/features/health/healthApi'
import { staggerRevealOnScroll } from '@/lib/animations/scrollAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { formatNumber } from '@/lib/date/format'

function AttentionList({ counts }) {
  const { t } = useTranslation('patient')
  const items = [
    counts.needsReview > 0 && {
      key: 'review',
      icon: ClipboardCheck,
      text: t('dashboard.attention.review', { count: counts.needsReview }),
      to: '/app/documents',
      action: t('dashboard.attention.reviewAction'),
    },
    counts.conflicts > 0 && {
      key: 'conflicts',
      icon: AlertTriangle,
      text: t('dashboard.attention.conflicts', { count: counts.conflicts }),
      to: '/app/timeline',
      action: t('dashboard.attention.timelineAction'),
    },
    counts.gaps > 0 && {
      key: 'gaps',
      icon: CalendarOff,
      text: t('dashboard.attention.gaps', { count: counts.gaps }),
      to: '/app/timeline',
      action: t('dashboard.attention.timelineAction'),
    },
  ].filter(Boolean)

  return (
    <section aria-labelledby="attention-title">
      <h2 id="attention-title" className="text-h4">
        {t('dashboard.attention.title')}
      </h2>
      {items.length === 0 ? (
        <p className="mt-3 text-body text-muted">{t('dashboard.attention.clear')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {items.map(({ key, icon: Icon, text, to, action }) => (
            <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
              <Icon className="size-5 shrink-0 text-warning-fg" aria-hidden="true" />
              <p className="min-w-0 flex-1 text-body font-semibold text-ink">{text}</p>
              <Button asChild variant="secondary" size="sm">
                <Link to={to}>
                  {action} <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Snapshot({ hemoglobin }) {
  const { t, i18n } = useTranslation('patient')
  const latest = hemoglobin.readings[hemoglobin.readings.length - 1]
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('dashboard.snapshot.title')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-caption font-semibold text-muted">{t('dashboard.snapshot.latest')}</p>
          <p className="text-figure">
            <span className="text-h2 font-bold text-ink">
              {formatNumber(latest.value, i18n.language, { minimumFractionDigits: 1 })}
            </span>{' '}
            <span className="text-small text-muted">{hemoglobin.unit}</span>
          </p>
          <p className="text-figure text-small text-muted">
            {t('dashboard.snapshot.reference', {
              low: hemoglobin.reference.low,
              high: hemoglobin.reference.high,
              unit: hemoglobin.unit,
            })}
          </p>
        </div>
        <LabChart
          readings={hemoglobin.readings}
          reference={hemoglobin.reference}
          unit={hemoglobin.unit}
          label={t('dashboard.snapshot.chartLabel')}
        />
        <p className="text-caption text-muted">{t('dashboard.snapshot.note')}</p>
      </CardContent>
    </Card>
  )
}

function QuickActions() {
  const { t } = useTranslation('patient')
  const actions = [
    { key: 'upload', icon: FileUp, to: '/app/documents' },
    { key: 'ask', icon: MessageSquareText, to: '/app/assistant' },
    { key: 'share', icon: Share2, to: '/app/share' },
  ]
  return (
    <section aria-labelledby="quick-title">
      <h2 id="quick-title" className="text-h4">
        {t('dashboard.quick.title')}
      </h2>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {actions.map(({ key, icon: Icon, to }) => (
          <li key={key}>
            <Link
              to={to}
              className="group flex min-h-14 items-center gap-3 py-3 transition-colors hover:text-teal-800"
            >
              <Icon className="size-5 shrink-0 text-teal-700" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold text-ink">
                  {t(`dashboard.quick.${key}`)}
                </span>
                <span className="block text-small text-muted">
                  {t(`dashboard.quick.${key}Body`)}
                </span>
              </span>
              <ArrowRight
                className="size-4 text-faint transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true">
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { t } = useTranslation('patient')
  const user = useSelector(selectUser)
  const { data, isLoading, isError, refetch } = useGetDashboardQuery()
  const ref = useRef(null)

  useGsapContext(ref, () => staggerRevealOnScroll(ref.current, '[data-block]'), [data?.counts])

  const firstName = user?.name?.replace(/^Dr\.?\s+/i, '').split(' ')[0]

  return (
    <div ref={ref}>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-h1">{t('dashboard.greeting', { name: firstName })}</h1>
          <p className="mt-1 text-body-lg text-muted">{t('dashboard.subtitle')}</p>
        </div>
        <Button asChild size="lg">
          <Link to="/app/documents">
            <Upload aria-hidden="true" />
            {t('dashboard.upload')}
          </Link>
        </Button>
      </header>

      <div className="mt-8">
        {isLoading && <DashboardSkeleton />}
        {isError && (
          <Card>
            <ErrorState onRetry={refetch} />
          </Card>
        )}
        {data && data.counts.documents === 0 && (
          <Card>
            <EmptyState
              icon={FileUp}
              title={t('dashboard.empty.title')}
              description={t('dashboard.empty.body')}
              action={
                <Button asChild>
                  <Link to="/app/documents">
                    <Upload aria-hidden="true" />
                    {t('dashboard.upload')}
                  </Link>
                </Button>
              }
            />
          </Card>
        )}
        {data && data.counts.documents > 0 && (
          <div className="grid gap-10 xl:grid-cols-[1.4fr_1fr]">
            <div className="space-y-10">
              <div data-block>
                <AttentionList counts={data.counts} />
              </div>
              <section data-block aria-labelledby="recent-title">
                <div className="flex items-center justify-between">
                  <h2 id="recent-title" className="text-h4">
                    {t('dashboard.recent.title')}
                  </h2>
                  <Link
                    to="/app/documents"
                    className="inline-flex min-h-11 items-center text-small font-semibold text-teal-700 hover:underline"
                  >
                    {t('dashboard.recent.viewAll')}
                  </Link>
                </div>
                <ul className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {data.recentDocuments.map((doc) => (
                    <DocumentRow key={doc.id} document={doc} />
                  ))}
                </ul>
              </section>
            </div>
            <div className="space-y-10">
              {data.hemoglobin && (
                <div data-block>
                  <Snapshot hemoglobin={data.hemoglobin} />
                </div>
              )}
              <div data-block>
                <QuickActions />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
