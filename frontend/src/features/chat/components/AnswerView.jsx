import { Info, ShieldCheck, TriangleAlert } from 'lucide-react'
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

const SCORE_TONE = {
  high: 'border-success-line bg-success-bg text-success-fg',
  medium: 'border-warning-line bg-warning-bg text-warning-fg',
  low: 'border-conflict-line bg-conflict-bg text-conflict-fg',
}

/** Deterministic backend "Record support" badge — never presented as medical accuracy. */
function EvidenceScoreBadge({ score }) {
  const { t } = useTranslation('assistant')
  if (!score || typeof score.value !== 'number') return null
  const tone = SCORE_TONE[score.level] ?? SCORE_TONE.medium
  const factorLabels = (score.factors ?? [])
    .map((key) => t(`evidenceScore.factors.${key}`, { defaultValue: key }))
    .filter(Boolean)

  return (
    <details className="mt-3 text-caption">
      <summary
        className={cn(
          'inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-semibold transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none',
          tone,
        )}
      >
        <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
        <span>
          {t('evidenceScore.label', {
            value: score.value,
            level: t(`evidenceScore.levels.${score.level}`, { defaultValue: score.level }),
          })}
        </span>
      </summary>
      <div className="mt-2 rounded-lg border border-line bg-surface p-2.5 text-muted">
        <p className="text-caption">{t('evidenceScore.note')}</p>
        {score.breakdown && (
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            <div>
              <dt className="text-[0.6875rem] uppercase">{t('evidenceScore.parts.verification')}</dt>
              <dd className="font-semibold text-ink">{score.breakdown.verification}/40</dd>
            </div>
            <div>
              <dt className="text-[0.6875rem] uppercase">{t('evidenceScore.parts.grounding')}</dt>
              <dd className="font-semibold text-ink">{score.breakdown.grounding}/30</dd>
            </div>
            <div>
              <dt className="text-[0.6875rem] uppercase">{t('evidenceScore.parts.ocr')}</dt>
              <dd className="font-semibold text-ink">{score.breakdown.ocr}/20</dd>
            </div>
            <div>
              <dt className="text-[0.6875rem] uppercase">{t('evidenceScore.parts.retrieval')}</dt>
              <dd className="font-semibold text-ink">{score.breakdown.retrieval}/10</dd>
            </div>
          </dl>
        )}
        {factorLabels.length > 0 && (
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-ink">
            {factorLabels.map((label, i) => (
              <li key={i}>{label}</li>
            ))}
          </ul>
        )}
      </div>
    </details>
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
      <EvidenceScoreBadge score={result?.evidenceScore} />
      <CitationChips citations={result?.citations} />
    </div>
  )
}
