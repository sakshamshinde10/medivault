import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { formatDate } from '@/lib/date/format'
import { documentTypeIcon } from '../documentTypes'

/** One document in a list: type icon, title, facility and date, status on the right. */
export function DocumentRow({ document, to }) {
  const { t, i18n } = useTranslation('health')
  const Icon = documentTypeIcon[document.type] ?? documentTypeIcon.dischargeSummary
  return (
    <li>
      <Link
        to={to ?? `/app/documents/${document.id}`}
        className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-subtle sm:grid-cols-[auto_1fr_auto] md:px-6"
      >
        <span className="grid size-10 place-items-center rounded-md bg-subtle text-navy-800">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-body font-semibold text-ink">{document.title}</span>
          <span className="block truncate text-small text-muted">
            {[document.type && t(`eventType.${document.type}`), document.facility]
              .filter(Boolean)
              .join(' · ')}{' '}
            · <time dateTime={document.date}>{formatDate(document.date, i18n.language)}</time>
          </span>
        </span>
        <span className="col-start-2 sm:col-start-auto">
          <StatusBadge status={document.status} />
        </span>
      </Link>
    </li>
  )
}
