import { Inbox } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import { useGetDoctorSharesQuery } from '@/features/doctor/doctorApi'
import { RedeemForm } from '@/features/doctor/components/RedeemForm'
import { formatDateTime } from '@/lib/date/format'

function ShareRow({ share }) {
  const { t, i18n } = useTranslation('doctor')
  const active = share.status === 'active'
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-ink">{share.patientName}</span>
        <span className="block text-small text-muted">
          {t('home.documents', { count: share.documentCount })} ·{' '}
          {active
            ? t('home.until', { date: formatDateTime(share.expiresAt, i18n.language) })
            : t(`home.${share.status}`)}
        </span>
      </span>
      <StatusBadge status={share.status} />
    </>
  )
  return (
    <li>
      {active ? (
        <Link
          to={`/doctor/shares/${share.id}`}
          className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle"
        >
          {body}
        </Link>
      ) : (
        <Link
          to={`/doctor/shares/${share.id}`}
          className="flex flex-wrap items-center gap-3 px-5 py-4 opacity-80 hover:bg-subtle"
        >
          {body}
        </Link>
      )}
    </li>
  )
}

export default function DoctorHomePage() {
  const { t } = useTranslation('doctor')
  const user = useSelector(selectUser)
  const { data, isLoading, isError, refetch } = useGetDoctorSharesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  })

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-h1">{t('home.heading', { name: user?.name })}</h1>
      <p className="mt-1 text-body-lg text-muted">{t('home.subtitle')}</p>

      <div className="mt-8">
        <RedeemForm />
      </div>

      <h2 className="mt-10 text-h3">{t('home.listTitle')}</h2>
      <div className="mt-3">
        {isLoading && <Skeleton className="h-32 w-full" aria-busy="true" />}
        {isError && (
          <div className="rounded-lg border border-line bg-surface">
            <ErrorState onRetry={refetch} />
          </div>
        )}
        {data && data.length === 0 && (
          <div className="rounded-lg border border-line bg-surface">
            <EmptyState
              icon={Inbox}
              title={t('home.emptyTitle')}
              description={t('home.emptyBody')}
            />
          </div>
        )}
        {data && data.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {data.map((s) => (
              <ShareRow key={s.id} share={s} />
            ))}
          </ul>
        )}
      </div>
      <p className="mt-6 text-caption text-muted">{t('home.note')}</p>
    </div>
  )
}
