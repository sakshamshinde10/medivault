import { Info, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import { CitationChips } from './CitationChips'

/** Renders plain-language paragraphs and simple "- " bullet lists safely (no HTML injection). */
function RichAnswer({ text, className }) {
  const blocks = String(text ?? '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)

  return (
    <div className={cn('space-y-2.5 text-body', className)}>
      {blocks.map((block, bi) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
        const isList = lines.every((l) => /^[-•*]\s+/.test(l))
        if (isList) {
          return (
            <ul key={bi} className="space-y-1.5">
              {lines.map((line, li) => (
                <li
                  key={li}
                  className="relative pl-4 before:absolute before:top-2.5 before:left-0 before:size-1.5 before:rounded-full before:bg-teal-600"
                >
                  {line.replace(/^[-•*]\s+/, '')}
                </li>
              ))}
            </ul>
          )
        }
        // Mixed paragraph + bullet lines inside one block
        const elements = []
        let bullets = []
        const flush = (key) => {
          if (!bullets.length) return
          elements.push(
            <ul key={key} className="space-y-1.5">
              {bullets.map((b, idx) => (
                <li
                  key={idx}
                  className="relative pl-4 before:absolute before:top-2.5 before:left-0 before:size-1.5 before:rounded-full before:bg-teal-600"
                >
                  {b}
                </li>
              ))}
            </ul>,
          )
          bullets = []
        }
        lines.forEach((line, li) => {
          if (/^[-•*]\s+/.test(line)) {
            bullets.push(line.replace(/^[-•*]\s+/, ''))
          } else {
            flush(`b-${bi}-${li}`)
            elements.push(<p key={`p-${bi}-${li}`}>{line}</p>)
          }
        })
        flush(`end-${bi}`)
        return (
          <div key={bi} className="space-y-1.5">
            {elements}
          </div>
        )
      })}
    </div>
  )
}

/** One dynamic Gemini assistant reply: source label, answer text, uncertainty note, then citations. */
export function AnswerView({ result }) {
  const { t } = useTranslation('assistant')
  const answer = result?.data?.answer ?? ''
  const scopeNote = result?.data?.outsideScope ? (
    <p className="mt-2 text-small text-muted">{t('scopeNote')}</p>
  ) : null

  if (result?.type === 'urgent') {
    return (
      <div>
        <div className="flex items-start gap-2 rounded-lg border border-conflict-line bg-conflict-bg px-4 py-3 text-conflict-fg">
          <TriangleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
          <RichAnswer text={answer} />
        </div>
        <CitationChips citations={result.citations} />
      </div>
    )
  }

  if (result?.type === 'notFound') {
    const reason = result.data?.reason
    return (
      <div className="flex items-start gap-2">
        <Info className="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <RichAnswer text={answer || t(`answers.notFound.${reason ?? 'notInRecords'}`)} />
          {scopeNote}
          {(reason === 'noDocuments' || reason === 'notInRecords') && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild variant="secondary" size="sm">
                <Link to="/app/documents">{t('answers.upload')}</Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/app/profile">{t('answers.profile')}</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      {result?.type === 'general' && (
        <p className="mb-1 text-caption font-semibold tracking-wide text-muted uppercase">
          {t('answers.general.label')}
        </p>
      )}
      {result?.type === 'mixed' && (
        <p className="mb-1 text-caption font-semibold tracking-wide text-muted uppercase">
          {t('answers.mixedLabel', {
            defaultValue: 'From your records + general context',
          })}
        </p>
      )}
      <RichAnswer text={answer} />
      {scopeNote}
      {(result?.uncertaintyNote || result?.uncertain) && (
        <p
          className={cn(
            'mt-3 flex items-start gap-1.5 text-small',
            result.uncertain === 'conflict' ? 'text-conflict-fg' : 'text-warning-fg',
          )}
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{result.uncertaintyNote || t(`uncertain.${result.uncertain}`)}</span>
        </p>
      )}
      <CitationChips citations={result?.citations} />
    </div>
  )
}
