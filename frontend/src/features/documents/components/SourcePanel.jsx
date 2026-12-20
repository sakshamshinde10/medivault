import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Maximize2, Minimize2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useMock } from '@/app/store/baseQuery'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import { useOpenOriginal } from '../useOpenOriginal'

/** The original, kept exactly as read. The line behind the value being checked is highlighted. */
export function SourcePanel({ documentId, lines, activeLine }) {
  const { t } = useTranslation('documents')
  const [expanded, setExpanded] = useState(false)
  const activeRef = useRef(null)
  const { open, loading, failed } = useOpenOriginal(documentId)

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [activeLine])

  return (
    <section aria-labelledby="source-title" className="rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3 md:px-6">
        <h2 id="source-title" className="text-h4">
          {t('review.originalTitle')}
        </h2>
        <div className="flex gap-1">
          {!useMock && (
            <Button variant="ghost" size="sm" loading={loading} onClick={open}>
              <ExternalLink aria-hidden="true" />
              {t('review.openOriginal')}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            {expanded ? t('review.collapse') : t('review.expand')}
          </Button>
        </div>
      </div>
      {failed && (
        <p role="alert" className="px-5 pt-3 text-small text-conflict-fg md:px-6">
          {t('review.openFailed')}
        </p>
      )}
      <div
        tabIndex={0}
        role="region"
        aria-label={t('review.originalTitle')}
        className={cn(
          'overflow-auto bg-subtle/60 p-5 font-mono text-body text-[13px] leading-6 focus-visible:ring-2 focus-visible:ring-teal-600/40 focus-visible:outline-none',
          expanded ? 'max-h-[36rem]' : 'max-h-56',
        )}
      >
        {lines.map((line, index) => (
          <p
            key={index}
            ref={index === activeLine ? activeRef : undefined}
            className={cn(
              'rounded-sm px-2 whitespace-pre-wrap transition-colors',
              index === activeLine && 'bg-teal-100 font-semibold text-teal-900',
            )}
          >
            {line}
          </p>
        ))}
      </div>
      <p className="border-t border-line px-5 py-3 text-small text-muted md:px-6">
        {t('review.originalNote')}
      </p>
    </section>
  )
}
