import { useEffect } from 'react'
import { AlertCircle, CheckCircle2, FileText, Loader2, X } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatNumber } from '@/lib/date/format'
import { useGetDocumentQuery, documentsApi } from '../documentsApi'
import {
  fileRemoved,
  queueCleared,
  selectUploadItems,
  uploadStatusChanged,
} from '../uploadQueueSlice'

function SizeLabel({ bytes }) {
  const { i18n } = useTranslation()
  const kb = bytes / 1024
  const value = kb >= 1024 ? kb / 1024 : kb
  return (
    <>
      {formatNumber(value, i18n.language, { maximumFractionDigits: 1 })} {kb >= 1024 ? 'MB' : 'KB'}
    </>
  )
}

// Polls the accepted document until the server has finished reading it.
function ProcessingWatcher({ item }) {
  const dispatch = useDispatch()
  const { data } = useGetDocumentQuery(item.documentId, { pollingInterval: 1200 })
  const settled = data && data.status !== 'processing'
  const failureCode = data?.status === 'failed' ? data.failureCode : null

  useEffect(() => {
    if (!settled) return
    if (failureCode) {
      dispatch(
        uploadStatusChanged({
          id: item.id,
          status: 'failed',
          error: `documents:failed.reasons.${failureCode}`,
        }),
      )
    } else {
      dispatch(uploadStatusChanged({ id: item.id, status: 'needs_review' }))
    }
    dispatch(documentsApi.util.invalidateTags([{ type: 'Document', id: 'LIST' }]))
  }, [settled, failureCode, dispatch, item.id])

  return null
}

function QueueRow({ item }) {
  const { t } = useTranslation('documents')
  const dispatch = useDispatch()
  const busy = item.status === 'queued' || item.status === 'uploading'

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
      {item.status === 'processing' && <ProcessingWatcher item={item} />}
      <FileText className="size-5 shrink-0 text-muted" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate text-body font-semibold text-ink">{item.name}</p>
        <p className="text-small text-muted">
          <SizeLabel bytes={item.size} />
        </p>
        {busy && (
          <div
            role="progressbar"
            aria-label={item.name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={item.progress}
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle"
          >
            <div
              className="h-full rounded-full bg-teal-600 transition-[width] duration-200"
              style={{ width: `${item.progress}%` }}
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-small font-semibold">
        {busy && (
          <span className="text-muted">{t('queue.uploading', { progress: item.progress })}</span>
        )}
        {item.status === 'processing' && (
          <span className="flex items-center gap-1.5 text-info-fg">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {t('queue.processing')}
          </span>
        )}
        {item.status === 'needs_review' && (
          <>
            <span className="flex items-center gap-1.5 text-success-fg">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {t('queue.ready')}
            </span>
            <Button asChild size="sm" variant="secondary">
              <Link to={`/app/documents/${item.documentId}`}>{t('queue.review')}</Link>
            </Button>
          </>
        )}
        {item.status === 'failed' && (
          <span role="alert" className="flex items-center gap-1.5 text-conflict-fg">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {t(item.error)}
          </span>
        )}
        {!busy && item.status !== 'processing' && (
          <Button
            size="icon"
            variant="ghost"
            className="size-9"
            aria-label={t('queue.remove', { name: item.name })}
            onClick={() => dispatch(fileRemoved(item.id))}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  )
}

export function UploadQueue() {
  const { t } = useTranslation('documents')
  const dispatch = useDispatch()
  const items = useSelector(selectUploadItems)
  if (items.length === 0) return null

  const hasFinished = items.some((i) => i.status === 'needs_review' || i.status === 'failed')

  return (
    <section aria-labelledby="queue-title">
      <div className="flex items-baseline justify-between">
        <h2 id="queue-title" className="text-h4">
          {t('queue.title')}
        </h2>
        {hasFinished && (
          <Button variant="link" size="sm" onClick={() => dispatch(queueCleared())}>
            {t('queue.clear')}
          </Button>
        )}
      </div>
      <ul
        aria-live="polite"
        className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface"
      >
        {items.map((item) => (
          <QueueRow key={item.id} item={item} />
        ))}
      </ul>
    </section>
  )
}
