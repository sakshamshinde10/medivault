import { useRef } from 'react'
import {
  Ban,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  FileStack,
  FileUp,
  Lock,
  QrCode,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { PatientIdentityHeader } from '@/components/medical/MedicalHighlights'
import { PageHeader, SectionCard, StatCard } from '@/components/shared/surfaces'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import { displayStatus } from '@/features/documents/documentStatus'
import { DocumentRow } from '@/features/documents/components/DocumentRow'
import { useGetDashboardQuery } from '@/features/health/healthApi'
import { DoctorSyncPanel } from '@/features/prescriptions/DoctorSyncPanel'
import { useGetSharesQuery } from '@/features/sharing/sharingApi'
import { staggerIn } from '@/lib/animations/entrance'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { formatDate } from '@/lib/date/format'

function ShareHero({ active }) {
  const { t } = useTranslation('patient')
  const points = [
    { icon: ShieldCheck, key: 'control' },
    { icon: Clock, key: 'limited' },
    { icon: Ban, key: 'revoke' },
  ]
  return (
    <section
      aria-labelledby="share-hero-title"
      className="group relative overflow-hidden rounded-2xl border border-white/10 bg-navy-900 text-white shadow-raised transition-shadow duration-300 hover:shadow-pop"
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-teal-500" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-28 size-72 rounded-full border border-teal-500/25 transition-transform duration-500 group-hover:scale-105"
      />
      <div className="relative p-5 md:p-6">
        <div className="flex items-start justify-between gap-4">
          <p className="inline-flex items-center gap-1.5 text-eyebrow !text-teal-200">
            <Share2 className="size-3.5" aria-hidden="true" />
            {t('dashboard.shareHero.eyebrow')}
          </p>
          <p
            className="rounded-full bg-white/10 px-3 py-1 text-caption font-semibold text-white"
            aria-label={t('dashboard.shareHero.activeLabel', { count: active })}
          >
            <span className="text-teal-200">{active}</span> {t('dashboard.shareHero.activeShort')}
          </p>
        </div>
        <h2 id="share-hero-title" className="mt-3 text-h3 !text-white">
          {t('dashboard.shareHero.title')}
        </h2>
        <p className="mt-2 text-body text-white/75">{t('dashboard.shareHero.body')}</p>

        <div
          aria-hidden="true"
          className="mt-4 flex items-center gap-4 rounded-xl border border-white/10 bg-white/5 p-4"
        >
          <span className="grid size-16 shrink-0 place-items-center rounded-lg bg-white text-navy-900">
            <QrCode className="size-10" />
          </span>
          <span className="min-w-0 space-y-2">
            <span className="flex items-center gap-2 text-small font-semibold text-white">
              <Lock className="size-3.5 text-teal-200" />
              {t('dashboard.shareHero.preview')}
            </span>
            <span className="block h-1.5 w-32 rounded-full bg-white/15" />
            <span className="block h-1.5 w-20 rounded-full bg-white/10" />
          </span>
        </div>

        <ul className="mt-4 space-y-1.5 text-small text-white/80">
          {points.map(({ icon: Icon, key }) => (
            <li key={key} className="flex items-center gap-2">
              <Icon className="size-4 shrink-0 text-teal-200" aria-hidden="true" />
              {t(`dashboard.shareHero.${key}`)}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row xl:flex-col 2xl:flex-row">
          <Button
            asChild
            size="lg"
            className="flex-1 bg-teal-500 text-navy-950 shadow-none transition-transform duration-200 hover:-translate-y-0.5 hover:bg-teal-200"
          >
            <Link to="/app/share">
              <Share2 aria-hidden="true" />
              {t('dashboard.shareHero.cta')}
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="flex-1 border border-white/25 text-white hover:bg-white/10 hover:text-white"
          >
            <Link to="/app/share">{t('dashboard.shareHero.manage')}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <Skeleton className="h-80 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { t, i18n } = useTranslation('patient')
  const user = useSelector(selectUser)
  const { data, isLoading, isError, refetch } = useGetDashboardQuery()
  const { data: shares } = useGetSharesQuery()
  const ref = useRef(null)

  useGsapContext(ref, () => staggerIn(ref.current, '[data-block]'), [data?.counts])

  const firstName = user?.name?.replace(/^Dr\.?\s+/i, '').split(' ')[0]
  const counts = data?.counts
  const confirmed = counts ? Math.max(0, counts.documents - counts.needsReview) : 0
  const activeShares = shares?.filter((s) => s.status === 'active').length ?? 0

  return (
    <div ref={ref}>
      <PageHeader
        eyebrow={formatDate(new Date(), i18n.language)}
        title={t('dashboard.greeting', { name: firstName })}
        description={
          counts && counts.documents > 0
            ? t('dashboard.summary', { count: counts.documents, confirmed })
            : t('dashboard.subtitle')
        }
        actions={
          <Button asChild size="lg">
            <Link to="/app/documents">
              <Upload aria-hidden="true" />
              {t('dashboard.upload')}
            </Link>
          </Button>
        }
      />

      <div className="mt-8 space-y-6">
        {user && (
          <PatientIdentityHeader
            name={user.name}
            patientCode={user.patientCode}
            dateLabel="Updated"
            date={new Date().toISOString()}
          />
        )}
        <DoctorSyncPanel />
        {isLoading && <DashboardSkeleton />}
        {isError && (
          <Card>
            <ErrorState onRetry={refetch} />
          </Card>
        )}
        {data && counts.documents === 0 && (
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
        {data && counts.documents > 0 && (
          <div className="space-y-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div data-block>
                <StatCard
                  icon={FileStack}
                  tone="navy"
                  label={t('dashboard.stats.documents')}
                  value={counts.documents}
                  hint={t('dashboard.stats.documentsHint')}
                  to="/app/documents"
                />
              </div>
              <div data-block>
                <StatCard
                  icon={CheckCircle2}
                  tone="teal"
                  label={t('dashboard.stats.confirmed')}
                  value={confirmed}
                  hint={t('dashboard.stats.confirmedHint')}
                  to="/app/passport"
                />
              </div>
              <div data-block>
                <StatCard
                  icon={ClipboardCheck}
                  tone="amber"
                  label={t('dashboard.stats.review')}
                  value={counts.needsReview}
                  hint={
                    counts.needsReview > 0
                      ? t('dashboard.stats.reviewHint')
                      : t('dashboard.stats.reviewDone')
                  }
                  to="/app/documents"
                />
              </div>
              <div data-block>
                <StatCard
                  icon={Share2}
                  tone="blue"
                  label={t('dashboard.stats.shares')}
                  value={activeShares}
                  hint={t('dashboard.stats.sharesHint')}
                  to="/app/share"
                />
              </div>
            </div>

            <div className="grid items-start gap-6 xl:grid-cols-[1.5fr_1fr]">
              <div data-block className="order-2 xl:order-1">
                <SectionCard
                  id="recent-title"
                  icon={FileStack}
                  tone="navy"
                  title={t('dashboard.recent.title')}
                  action={
                    <Link
                      to="/app/documents"
                      className="text-small font-semibold text-teal-700 hover:underline"
                    >
                      {t('dashboard.recent.viewAll')}
                    </Link>
                  }
                  className="[&>div:last-child]:p-0"
                >
                  <ul className="divide-y divide-line">
                    {data.recentDocuments.map((doc) => (
                      <DocumentRow
                        key={doc.id}
                        document={doc}
                        actionLabel={t(
                          displayStatus(doc) === 'ready'
                            ? 'dashboard.recent.review'
                            : 'dashboard.recent.open',
                        )}
                      />
                    ))}
                  </ul>
                </SectionCard>
              </div>
              <div data-block className="order-1 xl:order-2">
                <ShareHero active={activeShares} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
