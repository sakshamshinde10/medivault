import { useState } from 'react'
import { Check, ClipboardCopy, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/input'
import { useGetPassportQuery } from '@/features/health/healthApi'
import { buildVisitSummary } from '../visitSummary'

/** A draft the patient can edit before taking it to the doctor. Never sent anywhere by itself. */
export function VisitSummaryPanel() {
  const { t, i18n } = useTranslation('assistant')
  const { t: td } = useTranslation('documents')
  const { data, isError, refetch } = useGetPassportQuery()
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)

  if (isError) return <ErrorState onRetry={refetch} />

  const generate = () => {
    setText(buildVisitSummary(data, { t, td, lang: i18n.language }))
    setCopied(false)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div>
      <p className="max-w-2xl text-body text-muted">{t('summaryPanel.intro')}</p>
      <Button className="mt-4" disabled={!data || data.documentCount === 0} onClick={generate}>
        <FileText aria-hidden="true" />
        {text ? t('summaryPanel.regenerate') : t('summaryPanel.generate')}
      </Button>
      {data?.documentCount === 0 && (
        <p className="mt-2 text-small text-muted">{t('summaryPanel.noRecords')}</p>
      )}

      {text && (
        <div className="mt-6">
          <p
            role="note"
            className="mb-3 rounded-md border border-warning-line bg-warning-bg px-4 py-3 text-small font-semibold text-warning-fg"
          >
            {t('summaryPanel.disclaimer')}
          </p>
          <Label htmlFor="visit-summary">{t('summaryPanel.label')}</Label>
          <textarea
            id="visit-summary"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setCopied(false)
            }}
            rows={16}
            className="w-full rounded-md border border-line-strong bg-surface p-4 font-mono text-[13px] leading-6 text-ink shadow-xs focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button variant="secondary" onClick={copy}>
              {copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}
              {copied ? t('summaryPanel.copied') : t('summaryPanel.copy')}
            </Button>
            <p className="text-small text-muted" aria-live="polite">
              {t('summaryPanel.editHint')}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
