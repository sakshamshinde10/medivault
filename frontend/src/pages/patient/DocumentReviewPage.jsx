import { useState } from 'react'
import { AlertCircle, ArrowLeft, CheckCheck, FileQuestion, Loader2 } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { FieldRow } from '@/features/documents/components/FieldRow'
import { SourcePanel } from '@/features/documents/components/SourcePanel'
import {
  useConfirmClearFieldsMutation,
  useGetDocumentQuery,
  useRetryDocumentMutation,
  useUpdateFieldMutation,
} from '@/features/documents/documentsApi'
import { formatDate } from '@/lib/date/format'

function Processing({ documentId }) {
  const { t } = useTranslation('documents')
  // Same cache entry as the page; polling stops when this view unmounts.
  useGetDocumentQuery(documentId, { pollingInterval: 1200 })
  return (
    <div className="rounded-lg border border-line bg-surface" role="status">
      <EmptyState
        icon={Loader2}
        title={t('processing.title')}
        description={t('processing.body')}
        className="[&_svg]:animate-spin"
      />
    </div>
  )
}

function Failed({ documentId, code }) {
  const { t } = useTranslation('documents')
  const [retry, { isLoading }] = useRetryDocumentMutation()
  const reason = t(`failed.reasons.${code}`, { defaultValue: t('failed.reasons.AI_ERROR') })
  return (
    <div className="rounded-lg border border-line bg-surface" role="alert">
      <EmptyState icon={AlertCircle} title={t('failed.title')} description={reason} />
      <div className="flex justify-center pb-8">
        <Button variant="secondary" loading={isLoading} onClick={() => retry(documentId)}>
          {isLoading ? t('failed.retrying') : t('failed.retry')}
        </Button>
      </div>
    </div>
  )
}

function ReviewSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-2" aria-busy="true">
      <Skeleton className="h-80 w-full" />
      <Skeleton className="h-80 w-full" />
    </div>
  )
}

export default function DocumentReviewPage() {
  const { documentId } = useParams()
  const { t, i18n } = useTranslation('documents')
  const { t: th } = useTranslation('health')
  const dispatch = useDispatch()
  const { data: doc, isLoading, isError, error, refetch } = useGetDocumentQuery(documentId)
  const [updateField] = useUpdateFieldMutation()
  const [confirmClear, { isLoading: confirming }] = useConfirmClearFieldsMutation()
  const [activeLine, setActiveLine] = useState(-1)

  const failed = () => dispatch(toastAdded({ tone: 'error', title: t('review.saveFailed') }))

  const handleAction = (change) =>
    updateField({ documentId, ...change })
      .unwrap()
      .catch(failed)

  const handleConfirmClear = () =>
    confirmClear(documentId)
      .unwrap()
      .then(() => dispatch(toastAdded({ tone: 'success', title: t('review.confirmedClear') })))
      .catch(failed)

  const notFound = isError && error?.status === 404
  const fields = doc?.fields ?? []
  const reviewed = fields.filter((f) => f.state !== 'extracted').length
  const hasClear = fields.some(
    (f) => f.state === 'extracted' && f.value !== null && f.confidence >= 0.85,
  )

  return (
    <div>
      <Link
        to="/app/documents"
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('review.back')}
      </Link>

      {isLoading && <ReviewSkeleton />}
      {notFound && (
        <div className="mt-4 rounded-lg border border-line bg-surface">
          <EmptyState
            icon={FileQuestion}
            title={t('notFound.title')}
            description={t('notFound.body')}
          />
        </div>
      )}
      {isError && !notFound && (
        <div className="mt-4 rounded-lg border border-line bg-surface">
          <ErrorState onRetry={refetch} />
        </div>
      )}

      {doc && (
        <>
          <header className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-h1">{doc.title}</h1>
              <p className="mt-1 text-body text-muted">
                {[doc.type && th(`eventType.${doc.type}`), doc.facility]
                  .filter(Boolean)
                  .join(' · ')}{' '}
                · <time dateTime={doc.date}>{formatDate(doc.date, i18n.language)}</time>
              </p>
            </div>
            <StatusBadge status={doc.status} />
          </header>

          {doc.status === 'processing' ? (
            <div className="mt-8">
              <Processing documentId={documentId} />
            </div>
          ) : doc.status === 'failed' ? (
            <div className="mt-8">
              <Failed documentId={documentId} code={doc.failureCode} />
            </div>
          ) : (
            <>
              {doc.status === 'conflict' && (
                <p className="mt-6 rounded-md border border-conflict-line bg-conflict-bg px-4 py-3 text-body text-conflict-fg">
                  {t('review.conflictNote')}{' '}
                  <Link to="/app/timeline" className="font-semibold underline">
                    {t('review.conflictLink')}
                  </Link>
                </p>
              )}

              <div className="mt-8 grid items-start gap-8 lg:grid-cols-2">
                <SourcePanel lines={doc.sourceText ?? []} activeLine={activeLine} />

                <section
                  aria-labelledby="fields-title"
                  className="rounded-lg border border-line bg-surface"
                >
                  <div className="border-b border-line px-5 py-4 md:px-6">
                    <h2 id="fields-title" className="text-h4">
                      {t('review.fieldsTitle')}
                    </h2>
                    <p className="mt-0.5 text-small text-muted">{t('review.fieldsNote')}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-small font-semibold text-ink" aria-live="polite">
                        {t('review.progress', { done: reviewed, total: fields.length })}
                      </p>
                      {hasClear && (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={confirming}
                          onClick={handleConfirmClear}
                        >
                          <CheckCheck aria-hidden="true" />
                          {t('review.confirmClear')}
                        </Button>
                      )}
                    </div>
                    <div
                      role="progressbar"
                      aria-label={t('review.progress', { done: reviewed, total: fields.length })}
                      aria-valuemin={0}
                      aria-valuemax={fields.length}
                      aria-valuenow={reviewed}
                      className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle"
                    >
                      <div
                        className="h-full rounded-full bg-teal-600 transition-[width] duration-300"
                        style={{
                          width: `${fields.length ? (reviewed / fields.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                  <ul className="divide-y divide-line">
                    {fields.map((field) => (
                      <FieldRow
                        key={field.id}
                        field={field}
                        active={field.line >= 0 && field.line === activeLine}
                        onActivate={setActiveLine}
                        onAction={handleAction}
                      />
                    ))}
                  </ul>
                </section>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
