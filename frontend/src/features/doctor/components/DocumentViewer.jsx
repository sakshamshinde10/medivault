import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'
import { useGetDoctorDocumentQuery } from '../doctorApi'

/** Read-only view of one shared document: every value beside the original wording. */
export function DocumentViewer({ shareId, documentId }) {
  const { t, i18n } = useTranslation('doctor')
  const { t: td } = useTranslation('documents')
  const { t: th } = useTranslation('health')
  const { data, isFetching, isError, refetch } = useGetDoctorDocumentQuery({ shareId, documentId })

  if (isError) return <ErrorState onRetry={refetch} />
  if (isFetching && !data) return <Skeleton className="h-72 w-full" aria-busy="true" />
  if (!data) return null

  return (
    <article
      aria-labelledby="doc-title"
      className="rounded-lg border border-line bg-surface p-5 md:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="doc-title" className="text-h3">
            {data.title}
          </h2>
          <p className="text-small text-muted">
            {th(`eventType.${data.type}`)} · {data.facility} ·{' '}
            {formatDate(data.date, i18n.language)}
          </p>
        </div>
        <StatusBadge status={data.status} />
      </div>

      <dl className="mt-4 divide-y divide-line">
        {data.fields.map((f) => {
          const original = f.line >= 0 ? data.sourceText[f.line]?.trim() : null
          const confirmed = f.state === 'confirmed' || f.state === 'edited'
          return (
            <div key={f.id} className="py-3">
              <dt className="text-small font-semibold text-muted">{td(`fields.${f.key}`)}</dt>
              <dd className="mt-0.5 text-figure text-body font-semibold text-ink">
                {f.value ?? (
                  <span className="font-normal text-muted italic">{td('review.notAvailable')}</span>
                )}
                {f.value !== null && f.unit && (
                  <span className="ml-1.5 text-small font-normal text-muted">{f.unit}</span>
                )}
                {f.reference && (
                  <span className="ml-2 text-small font-normal text-muted">({f.reference})</span>
                )}
              </dd>
              <dd
                className={cn(
                  'mt-0.5 text-caption',
                  confirmed ? 'text-success-fg' : 'text-warning-fg',
                )}
              >
                {confirmed ? t('viewer.confirmed') : t('viewer.unconfirmed')}
                {f.state === 'edited' &&
                  f.original &&
                  ` · ${t('viewer.readAs', { value: f.original })}`}
              </dd>
              {original && (
                <dd className="mt-1 text-caption text-muted">
                  {t('viewer.original')} <code className="font-mono">{original}</code>
                </dd>
              )}
            </div>
          )
        })}
      </dl>
      <p className="mt-4 text-caption text-muted">{t('viewer.readOnly')}</p>
    </article>
  )
}
