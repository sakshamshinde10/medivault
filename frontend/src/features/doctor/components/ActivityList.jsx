import { useTranslation } from 'react-i18next'
import { formatDateTime } from '@/lib/date/format'

/** Compact audit rows: what happened, to whose record, and when. */
export function ActivityList({ items }) {
  const { t, i18n } = useTranslation('clinic')
  if (!items.length) return <p className="mt-3 text-body text-muted">{t('audit.empty')}</p>
  return (
    <ul className="mt-3 divide-y divide-line">
      {items.map((a) => (
        <li
          key={a.id}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5"
        >
          <span className="min-w-0 text-body">
            <span className="font-semibold">{t(`audit.types.${a.type}`)}</span>
            {' · '}
            {a.patientName}
            {a.label && <span className="text-muted"> · {a.label}</span>}
          </span>
          <time dateTime={a.at} className="text-small text-muted">
            {formatDateTime(a.at, i18n.language)}
          </time>
        </li>
      ))}
    </ul>
  )
}
