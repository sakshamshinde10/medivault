import { ScrollText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime } from '@/lib/date/format'
import { useGetAccessLogQuery } from '../sharingApi'

export function AccessLog() {
  const { t, i18n } = useTranslation('sharing')
  const { data, isLoading, isError, refetch } = useGetAccessLogQuery(undefined, {
    pollingInterval: 5000,
    skipPollingIfUnfocused: true,
  })

  if (isLoading) return <Skeleton className="h-40 w-full" aria-busy="true" />
  if (isError) return <ErrorState onRetry={refetch} />
  if (data.length === 0)
    return (
      <EmptyState icon={ScrollText} title={t('log.emptyTitle')} description={t('log.emptyBody')} />
    )

  return (
    <ol className="divide-y divide-line rounded-lg border border-line bg-surface">
      {data.map((e) => (
        <li key={e.id} className="px-5 py-3.5">
          <p className="text-body font-semibold text-ink">
            {t(`log.events.${e.type}`, {
              who: e.actor === 'patient' ? t('log.you') : e.actor,
              title: e.documentTitle,
            })}
          </p>
          <p className="text-small text-muted">
            <time dateTime={e.at}>{formatDateTime(e.at, i18n.language)}</time>
          </p>
        </li>
      ))}
    </ol>
  )
}
