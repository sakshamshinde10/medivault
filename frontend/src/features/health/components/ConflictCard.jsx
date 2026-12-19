import { CheckCircle2, EyeOff, RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/date/format'
import { ConflictNotice } from './ConflictNotice'

function Side({ side, docTitle, chosen }) {
  const { t, i18n } = useTranslation('timeline')
  return (
    <div className="rounded-md border border-conflict-line bg-surface p-3">
      <p className="text-figure text-small font-semibold text-muted">
        {formatDate(side.date, i18n.language)}
      </p>
      <p className="text-figure text-h4 text-ink">{side.value}</p>
      <Link
        to={`/app/documents/${side.documentId}`}
        className="text-small font-semibold text-teal-700 hover:underline"
      >
        {docTitle}
      </Link>
      {chosen && (
        <p className="mt-1 text-small font-semibold text-success-fg">{t('card.chosen')}</p>
      )}
    </div>
  )
}

/** One flagged disagreement between two records, in its open or settled form. */
export function ConflictCard({ conflict, docTitles, onResolve, onDismiss, onReopen }) {
  const { t } = useTranslation('timeline')
  const open = conflict.status === 'open'

  if (open) {
    return (
      <ConflictNotice
        title={t(`card.title.${conflict.kind}`, { subject: conflict.subject })}
        body={t('card.body')}
        sources={conflict.sides.map((side) => (
          <Side key={side.documentId} side={side} docTitle={docTitles[side.documentId]} />
        ))}
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onResolve}>
              <CheckCircle2 aria-hidden="true" />
              {t('card.resolve')}
            </Button>
            <Button size="sm" variant="secondary" onClick={onDismiss}>
              <EyeOff aria-hidden="true" />
              {t('card.dismiss')}
            </Button>
          </div>
        }
      />
    )
  }

  const resolved = conflict.status === 'resolved'
  const chosen = conflict.sides.find((s) => s.documentId === conflict.choice)
  return (
    <div className="rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-body font-semibold text-ink">
            {t(`card.title.${conflict.kind}`, { subject: conflict.subject })}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-small font-semibold text-success-fg">
            {resolved ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <EyeOff className="size-4" aria-hidden="true" />
            )}
            {resolved
              ? chosen
                ? t('card.resolvedChoice', { value: chosen.value })
                : t('card.resolvedNeither')
              : t('card.dismissed')}
          </p>
          {conflict.note && (
            <p className="mt-2 text-body text-small">
              <span className="font-semibold">{t('card.yourNote')}</span> {conflict.note}
            </p>
          )}
        </div>
        <Button size="sm" variant="ghost" onClick={onReopen}>
          <RotateCcw aria-hidden="true" />
          {t('card.reopen')}
        </Button>
      </div>
    </div>
  )
}
