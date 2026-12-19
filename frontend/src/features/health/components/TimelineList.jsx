import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { documentTypeIcon } from '@/features/documents/documentTypes'
import { formatDate, formatMonthYear } from '@/lib/date/format'
import { GapMarker } from './GapMarker'
import { TimelineEventRow } from './TimelineEventRow'

/** Newest first. Months with no documents appear as neutral markers between the events. */
export function TimelineList({ events, gaps }) {
  const { t, i18n } = useTranslation('health')
  const { t: td } = useTranslation('documents')
  const lang = i18n.language

  const items = [
    ...events.map((event) => ({ kind: 'event', sortKey: event.date, event })),
    ...gaps.map((month) => ({ kind: 'gap', sortKey: `${month}-15`, month })),
  ].sort((a, b) => b.sortKey.localeCompare(a.sortKey))

  return (
    <ol className="mt-5">
      {items.map((item, index) => {
        const last = index === items.length - 1
        if (item.kind === 'gap') {
          return (
            <GapMarker key={`gap-${item.month}`}>
              {t('gap', { month: formatMonthYear(`${item.month}-01`, lang) })}
            </GapMarker>
          )
        }
        const { event } = item
        const Icon = documentTypeIcon[event.type] ?? documentTypeIcon.dischargeSummary
        const detail = [
          event.facility,
          ...event.highlights.map(
            (h) => `${td(`fields.${h.key}`)} ${h.value}${h.unit ? ` ${h.unit}` : ''}`,
          ),
        ].join(' · ')
        return (
          <TimelineEventRow
            key={event.id}
            date={formatDate(event.date, lang)}
            icon={Icon}
            last={last}
            title={
              <Link
                to={`/app/documents/${event.documentId}`}
                className="hover:text-teal-800 hover:underline"
              >
                {event.title}
              </Link>
            }
            detail={detail}
            badge={<StatusBadge status={event.status} />}
          />
        )
      })}
    </ol>
  )
}
