import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date/format'
import { IconChip } from '@/components/shared/surfaces'
import { documentTypeIcon, documentTypeTone } from '../documentTypes'
import { displayStatus } from '../documentStatus'
import { DocStatus } from './DocStatus'

/** One document in a list: type icon, title, facility and date, status on the right. */
export function DocumentRow({ document, to, actionLabel }) {
  const { t, i18n } = useTranslation('health')
  const Icon = documentTypeIcon[document.type] ?? documentTypeIcon.dischargeSummary
  return (
    <li>
      <Link
        to={to ?? `/app/documents/${document.id}`}
        className="group grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-subtle sm:grid-cols-[auto_1fr_auto] md:px-6"
      >
        <IconChip icon={Icon} tone={documentTypeTone[document.type]} className="size-11" />
        <span className="min-w-0">
          <span className="block truncate text-body font-semibold text-ink">{document.title}</span>
          <span className="block truncate text-small text-muted">
            {[document.type && t(`eventType.${document.type}`), document.facility]
              .filter(Boolean)
              .join(' · ')}{' '}
            · <time dateTime={document.date}>{formatDate(document.date, i18n.language)}</time>
          </span>
        </span>
        <span className="col-start-2 flex items-center gap-3 sm:col-start-auto">
          <DocStatus status={displayStatus(document)} />
          {actionLabel && (
            <span className="inline-flex items-center gap-0.5 text-small font-semibold text-teal-700">
              {actionLabel}
              <ChevronRight
                className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}
