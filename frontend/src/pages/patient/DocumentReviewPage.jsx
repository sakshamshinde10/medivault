import { useRef, useState } from 'react'
import { AlertCircle, ArrowLeft, CheckCircle2, FileQuestion, Loader2 } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DocStatus } from '@/features/documents/components/DocStatus'
import { ReviewField } from '@/features/documents/components/ReviewField'
import { SourcePanel } from '@/features/documents/components/SourcePanel'
import {
  useConfirmDocumentMutation,
  useGetDocumentQuery,
  useRetryDocumentMutation,
  useUpdateFieldMutation,
} from '@/features/documents/documentsApi'
import { displayStatus } from '@/features/documents/documentStatus'
import { groupFields } from '@/features/documents/reviewGroups'
import { staggerIn } from '@/lib/animations/entrance'
import { useGsapContext } from '@/lib/animations/useGsapContext'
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

function Success() {
  const { t } = useTranslation('documents')
  return (
    <div
      role="status"
      className="rounded-lg border border-success-line bg-success-bg px-5 py-5 md:px-6"
    >
      <p className="flex items-start gap-3 text-body font-semibold text-success-fg">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        {t('success.message')}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/app/passport">{t('success.passport')}</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to="/app/timeline">{t('success.timeline')}</Link>
        </Button>
      </div>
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
  const [confirmDocument, { isLoading: confirming }] = useConfirmDocumentMutation()
  const [activeLine, setActiveLine] = useState(-1)
  const [detail, setDetail] = useState(false)
  const [justConfirmed, setJustConfirmed] = useState(false)
  const ref = useRef(null)
  const ready = Boolean(doc) && doc.status !== 'processing'
  useGsapContext(ref, () => staggerIn(ref.current, '[data-group]'), [ready])

  const failed = () => dispatch(toastAdded({ tone: 'error', title: t('review.saveFailed') }))

  const save = (fieldId, value) =>
    updateField({ documentId, fieldId, action: 'edit', value }).unwrap().catch(failed)
  const restore = (fieldId) =>
    updateField({ documentId, fieldId, action: 'reset' }).unwrap().catch(failed)
  const show = (line) => {
    setActiveLine(line)
    document
      .getElementById('source-title')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const confirm = () =>
    confirmDocument(documentId)
      .unwrap()
      .then(() => setJustConfirmed(true))
      .catch(failed)

  const notFound = isError && error?.status === 404
  const status = doc ? displayStatus(doc) : null
  const groups = doc ? groupFields(doc.fields) : []
  const hasFields = doc?.fields.some((f) => f.value !== null) ?? false

  return (
    <div ref={ref}>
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
          <header className="mt-2">
            <h1 className="text-h1">{t('review.heading')}</h1>
            <p className="mt-1 max-w-2xl text-body-lg text-muted">{t('review.subtitle')}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="min-w-0 text-body font-semibold text-ink">
                {doc.fileName ?? doc.title}
              </p>
              <p className="text-small text-muted">
                {[
                  doc.type && th(`eventType.${doc.type}`),
                  doc.date && formatDate(doc.date, i18n.language),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <DocStatus status={status} />
            </div>
          </header>

          {status === 'processing' ? (
            <div className="mt-8">
              <Processing documentId={documentId} />
            </div>
          ) : status === 'failed' ? (
            <div className="mt-8">
              <Failed documentId={documentId} code={doc.failureCode} />
            </div>
          ) : (
            <div className="mt-8 space-y-6">
              {justConfirmed && status === 'confirmed' && <Success />}

              {doc.status === 'conflict' && (
                <p className="rounded-md border border-warning-line bg-warning-bg px-4 py-3 text-body text-warning-fg">
                  {t('review.conflictNote')}{' '}
                  <Link to="/app/timeline" className="font-semibold underline">
                    {t('review.conflictLink')}
                  </Link>
                </p>
              )}

              <div className="grid items-start gap-6 lg:grid-cols-2 lg:gap-8">
                <div className="order-2 lg:sticky lg:top-24 lg:order-1">
                  <SourcePanel
                    documentId={documentId}
                    lines={doc.sourceText ?? []}
                    activeLine={activeLine}
                  />
                </div>

                <div className="order-1 space-y-6 lg:order-2">
                  {!hasFields && (
                    <p className="rounded-lg border border-line bg-surface px-5 py-4 text-body text-muted">
                      {t('review.nothingFound')}
                    </p>
                  )}
                  {groups.map((group) => (
                    <section
                      key={group.id}
                      data-group
                      aria-labelledby={`group-${group.id}`}
                      className="overflow-hidden rounded-lg border border-line bg-surface"
                    >
                      <h2
                        id={`group-${group.id}`}
                        className="border-b border-line px-5 py-3 text-h4 md:px-6"
                      >
                        {t(`groups.${group.id}`)}
                      </h2>
                      {group.fields.length === 0 ? (
                        <p className="px-5 py-4 text-body text-muted italic md:px-6">
                          {t('review.notAvailable')}
                        </p>
                      ) : (
                        <ul className="divide-y divide-line">
                          {group.fields.map((field) => (
                            <ReviewField
                              key={field.id}
                              field={field}
                              detail={detail}
                              active={field.line >= 0 && field.line === activeLine}
                              onShow={show}
                              onSave={save}
                              onRestore={restore}
                            />
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}

                  <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-2 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
                    {status === 'ready' && (
                      <Button size="lg" loading={confirming} onClick={confirm}>
                        <CheckCircle2 aria-hidden="true" />
                        {t('review.confirmInformation')}
                      </Button>
                    )}
                    {hasFields && (
                      <Button
                        size="lg"
                        variant="secondary"
                        aria-pressed={detail}
                        onClick={() => setDetail((d) => !d)}
                      >
                        {detail ? t('review.hideDetails') : t('review.reviewDetails')}
                      </Button>
                    )}
                    {status === 'confirmed' && !justConfirmed && (
                      <p className="text-small text-success-fg">{t('review.alreadyConfirmed')}</p>
                    )}
                  </div>
                  {status === 'ready' && (
                    <p className="text-small text-muted">{t('review.confirmNote')}</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
