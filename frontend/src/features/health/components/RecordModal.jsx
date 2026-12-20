import { useRef, useState } from 'react'
import { ExternalLink, Maximize2, Minimize2, ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMock } from '@/app/store/baseQuery'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { IconChip } from '@/components/shared/surfaces'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useGetDocumentQuery } from '@/features/documents/documentsApi'
import { documentTypeIcon, documentTypeTone } from '@/features/documents/documentTypes'
import { groupFields, isUncertain } from '@/features/documents/reviewGroups'
import { useOpenOriginal } from '@/features/documents/useOpenOriginal'
import { staggerIn } from '@/lib/animations/entrance'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'
import { ConflictNotice } from './ConflictNotice'

function Original({ doc, activeLine, expanded, onToggle }) {
  const { t } = useTranslation('timeline')
  const { t: td } = useTranslation('documents')
  const { open, loading, failed } = useOpenOriginal(doc.id)
  const lines = doc.sourceText ?? []

  return (
    <section
      aria-labelledby="record-original-title"
      className="flex min-h-0 flex-col border-line bg-subtle/50 lg:border-r"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-5 py-3">
        <div className="min-w-0">
          <h3 id="record-original-title" className="text-h4">
            {td('review.originalTitle')}
          </h3>
          <p className="truncate text-small text-muted">{doc.fileName ?? doc.title}</p>
        </div>
        <div className="flex gap-1">
          {!useMock && (
            <Button variant="ghost" size="sm" loading={loading} onClick={open}>
              <ExternalLink aria-hidden="true" />
              {td('review.openOriginal')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={expanded}
            onClick={onToggle}
            className="hidden lg:inline-flex"
          >
            {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            {expanded ? t('record.smaller') : t('record.larger')}
          </Button>
        </div>
      </div>
      {failed && (
        <p role="alert" className="px-5 pt-3 text-small text-conflict-fg">
          {td('review.openFailed')}
        </p>
      )}
      <div
        tabIndex={0}
        role="region"
        aria-label={td('review.originalTitle')}
        className="max-h-72 min-h-0 flex-1 overflow-auto p-5 font-mono text-body text-[13px] leading-6 focus-visible:ring-2 focus-visible:ring-teal-600/40 focus-visible:outline-none lg:max-h-none"
      >
        <div className="mx-auto max-w-xl rounded-md border border-line bg-surface p-5 shadow-card">
          {lines.map((line, i) => (
            <p
              key={i}
              ref={i === activeLine ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
              className={cn(
                'rounded-sm px-2 whitespace-pre-wrap',
                i === activeLine && 'bg-teal-100 font-semibold text-teal-900',
              )}
            >
              {line}
            </p>
          ))}
        </div>
      </div>
      <p className="border-t border-line bg-surface px-5 py-2.5 text-small text-muted">
        {t('record.pageNote')}
      </p>
    </section>
  )
}

function Field({ field, onShow }) {
  const { t } = useTranslation('timeline')
  const { t: td } = useTranslation('documents')
  const label = td(`fields.${field.key}`, { defaultValue: field.key })
  const missing = field.value === null || field.value === ''
  const verified = field.state === 'confirmed' || field.state === 'edited'
  const uncertain = isUncertain(field)

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h4 className="text-small font-semibold text-muted">{label}</h4>
        {!missing && (
          <span
            className={cn(
              'inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold',
              verified
                ? 'border-success-line bg-success-bg text-success-fg'
                : 'border-line bg-subtle text-body',
            )}
          >
            {verified ? td('review.confirmedByYou') : td('review.aiExtracted')}
          </span>
        )}
      </div>
      {missing ? (
        <p className="mt-0.5 text-body text-muted italic">{td('review.notAvailable')}</p>
      ) : (
        <p className="mt-0.5 text-figure text-lg font-semibold text-ink">
          {field.value}
          {field.unit && (
            <span className="ml-1.5 text-small font-normal text-muted">{field.unit}</span>
          )}
        </p>
      )}
      {field.reference && (
        <p className="text-small text-muted">
          {td('review.reference', { range: field.reference })}
        </p>
      )}
      {!missing && (
        <p className="mt-1 text-small text-muted">
          {field.line >= 0 ? (
            <>
              {t('record.sourceLine', { line: field.line + 1 })}
              {' · '}
              <button
                type="button"
                onClick={() => onShow(field.line)}
                className="font-semibold text-teal-700 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                {t('record.showInOriginal')}
              </button>
            </>
          ) : (
            t('record.notLocated')
          )}
        </p>
      )}
      {uncertain && (
        <p className="mt-1.5 rounded-md border border-warning-line bg-warning-bg px-2.5 py-1.5 text-small text-warning-fg">
          <span className="font-semibold">{td('review.checkThis')}</span>{' '}
          {field.line < 0 ? t('record.whyNotFound') : t('record.whyLowConfidence')}
        </p>
      )}
    </li>
  )
}

function Conflicts({ conflicts, docTitles }) {
  const { t, i18n } = useTranslation('timeline')
  return conflicts.map((c) => (
    <div key={c.id} data-section>
      <ConflictNotice
        title={t(`card.title.${c.kind}`, { subject: c.subject })}
        body={t('record.conflictBody')}
        sources={c.sides.map((side) => (
          <div
            key={side.documentId}
            className="rounded-md border border-conflict-line bg-surface p-3"
          >
            <p className="text-small font-semibold text-muted">
              {docTitles[side.documentId]} · {formatDate(side.date, i18n.language)}
            </p>
            <p className="text-figure text-h4 text-ink">{side.value}</p>
            <Link
              to={`/app/documents/${side.documentId}`}
              className="text-small font-semibold text-teal-700 hover:underline"
            >
              {t('record.reviewSource')}
            </Link>
          </div>
        ))}
      />
    </div>
  ))
}

function Detail({ event, conflicts, docTitles }) {
  const { t, i18n } = useTranslation('timeline')
  const { t: td } = useTranslation('documents')
  const { t: th } = useTranslation('health')
  const { data: doc, isLoading, isError, refetch } = useGetDocumentQuery(event.documentId)
  const { open, loading } = useOpenOriginal(event.documentId)
  const [activeLine, setActiveLine] = useState(-1)
  const [expanded, setExpanded] = useState(false)
  const bodyRef = useRef(null)
  useGsapContext(bodyRef, () => staggerIn(bodyRef.current, '[data-section]', { y: 8 }), [
    Boolean(doc),
  ])

  const Icon = documentTypeIcon[event.type] ?? documentTypeIcon.dischargeSummary
  const groups = doc ? groupFields(doc.fields) : []
  const needsConfirm = doc?.fields.some((f) => f.state === 'extracted' && f.value !== null)

  return (
    <>
      <header className="flex items-start gap-3 border-b border-line px-5 py-4 pr-14 md:px-6">
        <IconChip icon={Icon} tone={documentTypeTone[event.type] ?? 'navy'} className="size-11" />
        <div className="min-w-0">
          <DialogTitle className="text-h3 leading-tight">{event.title}</DialogTitle>
          <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-small">
            <span>{th(`eventType.${event.type}`, { defaultValue: event.type })}</span>
            <span className="text-figure font-semibold text-ink">
              {formatDate(event.date, i18n.language)}
            </span>
            <StatusBadge status={event.status} />
          </DialogDescription>
        </div>
      </header>

      <div
        ref={bodyRef}
        className={cn(
          'grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:overflow-hidden',
          expanded ? 'lg:grid-cols-1' : 'lg:grid-cols-2',
        )}
      >
        {isLoading && (
          <div className="space-y-3 p-6 lg:col-span-2" aria-busy="true">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="h-56 w-full" />
          </div>
        )}
        {isError && (
          <div className="lg:col-span-2">
            <ErrorState onRetry={refetch} />
          </div>
        )}
        {doc && (
          <>
            <Original
              doc={doc}
              activeLine={activeLine}
              expanded={expanded}
              onToggle={() => setExpanded((e) => !e)}
            />
            <div className={cn('min-h-0 overflow-y-auto px-5 py-4 md:px-6', expanded && 'hidden')}>
              <div className="space-y-4">
                <Conflicts conflicts={conflicts} docTitles={docTitles} />
                <section data-section aria-labelledby="rec-details">
                  <h3 id="rec-details" className="text-eyebrow !text-muted">
                    {td('groups.details')}
                  </h3>
                  <ul className="mt-1 divide-y divide-line">
                    <li className="py-3">
                      <h4 className="text-small font-semibold text-muted">
                        {t('record.facility')}
                      </h4>
                      <p className="mt-0.5 text-lg font-semibold text-ink">
                        {doc.facility || (
                          <span className="text-base font-normal text-muted italic">
                            {td('review.notAvailable')}
                          </span>
                        )}
                      </p>
                    </li>
                    {groups
                      .filter((g) => g.id === 'details')
                      .flatMap((g) => g.fields)
                      .map((f) => (
                        <Field key={f.id} field={f} onShow={setActiveLine} />
                      ))}
                  </ul>
                </section>
                {groups
                  .filter((g) => g.id !== 'details')
                  .map((g) => (
                    <section key={g.id} data-section aria-labelledby={`rec-${g.id}`}>
                      <h3 id={`rec-${g.id}`} className="text-eyebrow !text-muted">
                        {td(`groups.${g.id}`)}
                      </h3>
                      <ul className="mt-1 divide-y divide-line">
                        {g.fields.map((f) => (
                          <Field key={f.id} field={f} onShow={setActiveLine} />
                        ))}
                      </ul>
                    </section>
                  ))}
              </div>
            </div>
          </>
        )}
      </div>

      <footer className="flex flex-col-reverse gap-2 border-t border-line bg-surface px-5 py-3 sm:flex-row sm:items-center sm:justify-end md:px-6">
        <DialogClose asChild>
          <Button variant="ghost">{t('record.close')}</Button>
        </DialogClose>
        {!useMock && (
          <Button variant="secondary" loading={loading} onClick={open}>
            <ExternalLink aria-hidden="true" />
            {td('review.openOriginal')}
          </Button>
        )}
        <Button asChild variant={needsConfirm ? 'primary' : 'secondary'}>
          <Link to={`/app/documents/${event.documentId}`}>
            <ClipboardCheck aria-hidden="true" />
            {needsConfirm ? t('record.reviewConfirm') : t('record.viewDocument')}
          </Link>
        </Button>
      </footer>
    </>
  )
}

/** Large detail view over the timeline. Keeps scroll position and filters; focus returns to the card. */
export function RecordModal({ selection, open, conflicts, docTitles, onClose }) {
  const event = selection?.event
  const related = (conflicts ?? []).filter(
    (c) => c.status === 'open' && c.sides.some((s) => s.documentId === event?.documentId),
  )
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {event && (
        <DialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            selection.opener?.focus()
          }}
          className="flex h-[100svh] max-h-[100svh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[calc(100svh-2rem)] sm:max-h-[calc(100svh-2rem)] sm:w-[calc(100vw-2rem)] sm:rounded-xl lg:h-[85svh] lg:max-h-[85svh] lg:w-[72vw] lg:max-w-[1240px]"
        >
          <Detail event={event} conflicts={related} docTitles={docTitles} />
        </DialogContent>
      )}
    </Dialog>
  )
}
