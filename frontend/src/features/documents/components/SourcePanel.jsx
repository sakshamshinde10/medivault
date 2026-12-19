import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils/cn'

/** The original text, kept exactly as read. The line behind the focused field is highlighted. */
export function SourcePanel({ lines, activeLine }) {
  const { t } = useTranslation('documents')
  return (
    <section
      aria-labelledby="source-title"
      className="rounded-lg border border-line bg-surface lg:sticky lg:top-24"
    >
      <div className="border-b border-line px-5 py-4 md:px-6">
        <h2 id="source-title" className="text-h4">
          {t('review.sourceTitle')}
        </h2>
        <p className="mt-0.5 text-small text-muted">{t('review.sourceNote')}</p>
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label={t('review.sourceTitle')}
        className="max-h-72 overflow-auto bg-subtle/60 p-5 font-mono text-body text-[13px] leading-6 focus-visible:ring-2 focus-visible:ring-teal-600/40 focus-visible:outline-none lg:max-h-[28rem]"
      >
        {lines.map((line, index) => (
          <p
            key={index}
            className={cn(
              'rounded-sm px-2 whitespace-pre-wrap transition-colors',
              index === activeLine && 'bg-teal-100 font-semibold text-teal-900',
            )}
          >
            {line}
          </p>
        ))}
      </div>
    </section>
  )
}
