import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/input'
import { useGetDocumentsQuery } from '@/features/documents/documentsApi'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'
import { useExplainDocumentMutation } from '../chatApi'
import { CitationChips } from './CitationChips'

const icons = { below: ArrowDown, above: ArrowUp, within: Check }

function FieldExplanation({ field, sourceText }) {
  const { t } = useTranslation('assistant')
  const { t: td } = useTranslation('documents')
  const Icon = icons[field.position]
  const original = field.line >= 0 ? sourceText?.[field.line]?.trim() : null
  const uncertain = field.value !== null && field.confidence < 0.7

  return (
    <li className="py-4">
      <p className="text-body font-semibold text-ink">{td(`fields.${field.key}`)}</p>
      <p className="text-small text-muted">{td(`fieldHelp.${field.key}`)}</p>
      <p className="mt-2 text-figure text-h4 text-ink">
        {field.value ?? (
          <span className="text-body text-muted italic">{td('review.notAvailable')}</span>
        )}
        {field.value !== null && field.unit && (
          <span className="ml-1.5 text-small font-normal text-muted">{field.unit}</span>
        )}
      </p>
      {Icon && (
        <p
          className={cn(
            'mt-1 flex items-center gap-1.5 text-small font-semibold',
            field.position === 'within' ? 'text-success-fg' : 'text-warning-fg',
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
          {t(`explain.position.${field.position}`)}
          {field.reference && <span className="font-normal text-muted"> ({field.reference})</span>}
        </p>
      )}
      {uncertain && (
        <p className="mt-1 text-small font-semibold text-warning-fg">{td('confidence.low')}</p>
      )}
      {field.state === 'extracted' && field.value !== null && (
        <Badge tone="neutral" className="mt-2">
          {t('explain.unconfirmed')}
        </Badge>
      )}
      {original && (
        <p className="mt-2 text-caption text-muted">
          {t('explain.original')} <code className="font-mono">{original}</code>
        </p>
      )}
    </li>
  )
}

/** Summary, then what each diagnosis or unusual result means and how it is commonly managed. */
function Overview({ overview }) {
  const { t } = useTranslation('assistant')
  const { t: td } = useTranslation('documents')
  if (!overview?.available) {
    return <p className="mt-3 text-small text-muted">{t('explain.overviewUnavailable')}</p>
  }
  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-lg bg-tint-teal/60 px-4 py-3">
        <h3 className="text-body font-bold text-ink">{t('explain.summary')}</h3>
        <p className="mt-1 text-body">{overview.summary}</p>
      </div>
      {overview.topics.length === 0 && (
        <p className="text-small text-muted">{t('explain.noDiagnosis')}</p>
      )}
      {overview.topics.map((topic) => (
        <article key={topic.id} className="rounded-lg border border-line px-4 py-3">
          <p className="text-caption font-semibold text-muted">
            {t(topic.kind === 'diagnosis' ? 'explain.diagnosis' : 'explain.unusual')}
          </p>
          <h3 className="text-h4 text-ink">
            {topic.kind === 'diagnosis'
              ? topic.name
              : `${td(`fields.${topic.key}`)}: ${t(`explain.position.${topic.position}`)}`}
          </h3>
          <h4 className="mt-2 text-small font-bold text-ink">{t('explain.meaning')}</h4>
          <p className="text-body">{topic.meaning}</p>
          <h4 className="mt-3 text-small font-bold text-ink">{t('explain.steps')}</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-body">
            {topic.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
          <p className="mt-3 rounded-md bg-warning-bg px-3 py-2 text-small text-warning-fg">
            <strong>{t('explain.urgent')}</strong> {topic.urgent}
          </p>
        </article>
      ))}
      <p className="text-small text-muted">{t('explain.generalNote')}</p>
    </div>
  )
}

/** Explains one document in plain words. The original wording is always shown beside it. */
export function ExplainPanel() {
  const { t, i18n } = useTranslation('assistant')
  const { data: documents = [] } = useGetDocumentsQuery('all')
  const [explain, { data: result, isLoading, isError, reset }] = useExplainDocumentMutation()
  const [documentId, setDocumentId] = useState('')
  const options = documents.filter((d) => !['processing', 'failed'].includes(d.status))

  return (
    <div>
      <p className="max-w-2xl text-body text-muted">{t('explain.intro')}</p>

      {documents.length > 0 && options.length === 0 && (
        <p className="mt-3 rounded-md border border-warning-line bg-warning-bg px-3.5 py-2.5 text-small text-warning-fg">
          No readable documents are ready to explain yet. Retry failed uploads from Documents or
          wait for processing to finish.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Label htmlFor="explain-doc" required>
            {t('explain.choose')}
          </Label>
          <select
            id="explain-doc"
            required
            value={documentId}
            onChange={(e) => {
              setDocumentId(e.target.value)
              reset()
            }}
            className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-[15px] text-ink shadow-xs focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none md:h-10 md:text-sm"
          >
            <option value="">{t('explain.placeholder')}</option>
            {options.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} · {formatDate(d.date, i18n.language)}
              </option>
            ))}
          </select>
        </div>
        <Button
          disabled={!documentId}
          loading={isLoading}
          onClick={() => explain({ documentId, language: i18n.language })}
        >
          {t('explain.action')}
        </Button>
      </div>

      {isLoading && (
        <p className="mt-4 flex items-center gap-2 text-small text-muted" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t('ask.thinking')}
        </p>
      )}
      {isError && (
        <p role="alert" className="mt-4 text-body text-conflict-fg">
          {t('error')}
        </p>
      )}

      {result && (
        <section
          aria-live="polite"
          className="mt-6 rounded-lg border border-line bg-surface p-5 md:p-6"
        >
          <h2 className="text-h4">{t('explain.resultTitle', { title: result.title })}</h2>
          <p className="text-small text-muted">{formatDate(result.date, i18n.language)}</p>
          <Overview overview={result.overview} />
          <h3 className="mt-6 text-body font-bold text-ink">{t('explain.values')}</h3>
          <ul className="mt-2 divide-y divide-line">
            {result.fields.map((f, i) => (
              <FieldExplanation key={`${f.key}-${i}`} field={f} sourceText={result.sourceText} />
            ))}
          </ul>
          <CitationChips
            citations={[
              {
                kind: 'document',
                documentId: result.documentId,
                title: result.title,
                date: result.date,
              },
            ]}
          />
          <p className="mt-4 text-caption text-muted">{t('explain.disclaimer')}</p>
        </section>
      )}
    </div>
  )
}
