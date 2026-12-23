import { useEffect, useState } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/feedback/ErrorState'
import { cn } from '@/lib/utils/cn'
import { ocrApi, useCancelOcrMutation, useGetOcrQuery, useStartOcrMutation } from './ocrApi'
import { PageViewer } from './PageViewer'
import { ReviewForm } from './ReviewForm'

const STAGES = ['queued', 'preparing', 'reading', 'comparing', 'rereading', 'saving']
const CLASSES = [
  'handwrittenPrescription',
  'printedPrescription',
  'mixedPrescription',
  'digitalPrescription',
  'labReport',
  'otherMedical',
]
const isActive = (job) => ['queued', 'running'].includes(job?.status)

/** The stage the server reports. No invented percentages. */
function Progress({ documentId, job }) {
  const { t } = useTranslation('ocr')
  const [cancel, { isLoading }] = useCancelOcrMutation()
  const at = STAGES.indexOf(job.stage)
  return (
    <div role="status" className="rounded-xl border border-line bg-surface p-5">
      <h2 className="text-h4">{t('progress.title')}</h2>
      <ol className="mt-3 space-y-2">
        {STAGES.map((stage, i) => (
          <li
            key={stage}
            aria-current={i === at ? 'step' : undefined}
            className={cn('flex items-center gap-2 text-body', i > at && 'text-muted')}
          >
            {i < at ? (
              <Check className="size-4 text-success-fg" aria-hidden="true" />
            ) : i === at ? (
              <Loader2 className="size-4 animate-spin text-teal-700" aria-hidden="true" />
            ) : (
              <span className="size-4" aria-hidden="true" />
            )}
            {t(`progress.${stage}`)}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-small text-muted">{t('progress.note')}</p>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        loading={isLoading}
        onClick={() => cancel(documentId)}
      >
        {t('progress.cancel')}
      </Button>
    </div>
  )
}

function Workspace({ documentId, result }) {
  const { t } = useTranslation('ocr')
  const [page, setPage] = useState(1)
  const [box, setBox] = useState(null)
  const [start, { isLoading }] = useStartOcrMutation()
  const issues = [...new Set(result.quality.flatMap((q) => q.issues))]

  const select = (source) => {
    if (source?.page) setPage(source.page)
    setBox(source?.box ?? null)
  }

  return (
    <div className="space-y-4">
      {!result.providers.ocr.ok && (
        <p role="note" className="rounded-md bg-warning-bg px-4 py-3 text-small text-warning-fg">
          {t(`providers.${result.providers.ocr.reason ?? 'error'}`, t('providers.error'))}
        </p>
      )}
      {issues.length > 0 && (
        <div className="rounded-md border border-line bg-surface px-4 py-3 text-small">
          <p className="font-semibold text-ink">{t('quality.title')}</p>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {issues.map((issue) => (
              <li key={issue}>{t(`quality.${issue}`)}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-small">
        <label htmlFor="doc-class" className="font-semibold text-ink">
          {t('class.label')}
        </label>
        <select
          id="doc-class"
          value={result.documentClass}
          disabled={isLoading}
          onChange={(e) => start({ documentId, consent: true, documentClass: e.target.value })}
          className="h-10 rounded-md border border-line-strong bg-surface px-3 text-ink"
        >
          {CLASSES.map((c) => (
            <option key={c} value={c}>
              {t(`class.${c}`)}
            </option>
          ))}
        </select>
        <span className="text-muted">{t('class.hint')}</span>
      </div>
      <p className="text-small text-muted">{t('legend')}</p>
      {!result.dictionary.available && (
        <p className="text-small text-muted">{t('dictionary.unavailable')}</p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="lg:sticky lg:top-24">
          <PageViewer
            documentId={documentId}
            pageCount={result.pageCount}
            page={page}
            onPage={(n) => {
              setPage(n)
              setBox(null)
            }}
            box={box}
          />
          {result.transcript.some((p) => p.lines.length) && (
            <details className="mt-3 rounded-xl border border-line bg-surface px-4 py-3">
              <summary className="cursor-pointer text-small font-semibold text-ink">
                {t('viewer.transcript')}
              </summary>
              <pre className="mt-2 text-caption whitespace-pre-wrap text-muted">
                {result.transcript.map((p) => p.lines.join('\n')).join('\n\n')}
              </pre>
            </details>
          )}
        </div>
        <ReviewForm
          key={`${result.stats.regionPasses}-${result.reviewedAt}`}
          documentId={documentId}
          result={result}
          onSelect={select}
        />
      </div>
    </div>
  )
}

export function OcrReview({ documentId }) {
  const { t } = useTranslation('ocr')
  const dispatch = useDispatch()
  const cached = ocrApi.endpoints.getOcr.useQueryState(documentId)
  const { data, isLoading, isError, refetch } = useGetOcrQuery(documentId, {
    pollingInterval: isActive(cached.data?.job) ? 1500 : 0,
  })
  const jobStatus = data?.job?.status

  // When a job finishes, the document header and lists need the new status too.
  useEffect(() => {
    if (jobStatus === 'done' || jobStatus === 'failed') {
      dispatch(ocrApi.util.invalidateTags([{ type: 'Document', id: documentId }]))
    }
  }, [dispatch, documentId, jobStatus])

  if (isLoading) return <Skeleton className="h-96 w-full" />
  if (isError && !data) return <ErrorState onRetry={refetch} />
  return (
    <div className="space-y-4">
      {isError && (
        <p role="alert" className="rounded-md bg-warning-bg px-4 py-3 text-small text-warning-fg">
          {t('progress.offline')}
        </p>
      )}
      {isActive(data.job) && <Progress documentId={documentId} job={data.job} />}
      {/* A line being re-read keeps the workspace on screen; a full scan replaces it. */}
      {data.result && !(isActive(data.job) && data.job.kind === 'scan') && (
        <Workspace documentId={documentId} result={data.result} />
      )}
    </div>
  )
}
