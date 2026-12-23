import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  MedicalDateBadge,
  SourceInformationBadge,
} from '@/components/medical/MedicalHighlights'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { IconChip } from '@/components/shared/surfaces'
import { documentTypeIcon, documentTypeTone } from '@/features/documents/documentTypes'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const accent = { teal: 'bg-teal-600', blue: 'bg-blue-600', navy: 'bg-navy-800' }

/** One record as a compact, near-square card. The whole card opens the detail view. */
export function RecordCard({ event, onOpen }) {
  const { t, i18n } = useTranslation('health')
  const { t: td } = useTranslation('documents')
  const Icon = documentTypeIcon[event.type] ?? documentTypeIcon.dischargeSummary
  const tone = documentTypeTone[event.type] ?? 'navy'
  const conflict = event.status === 'conflict'
  const date = formatDate(event.date, i18n.language)
  const typeLabel = t(`eventType.${event.type}`, { defaultValue: event.type })

  return (
    <li data-card className="min-w-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${typeLabel}: ${event.title}, ${date}`}
        onClick={(e) => onOpen(event, e.currentTarget)}
        className={cn(
          'group relative flex h-full min-h-[14.5rem] w-full flex-col overflow-hidden rounded-xl border bg-surface p-4 text-left shadow-card',
          'transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-raised',
          'focus-visible:ring-4 focus-visible:ring-teal-600/25 focus-visible:outline-none',
          conflict ? 'border-conflict-line' : 'border-line hover:border-line-strong',
        )}
      >
        <span
          aria-hidden="true"
          className={cn('absolute inset-x-0 top-0 h-0.5', conflict ? 'bg-red-600' : accent[tone])}
        />
        <div className="flex items-start justify-between gap-3">
          <IconChip icon={Icon} tone={conflict ? 'red' : tone} />
          <div className="flex flex-col items-end gap-1">
            <p className="text-eyebrow !text-muted">{typeLabel}</p>
            <MedicalDateBadge
              label={event.source === 'doctorEntered' ? 'Issued' : 'Date'}
              date={event.date}
              tone={event.source === 'doctorEntered' ? 'teal' : 'navy'}
            />
          </div>
        </div>

        <h3 className="mt-4 line-clamp-2 text-h4 font-bold text-navy-900">{event.title}</h3>
        {event.facility && (
          <p className="mt-0.5 truncate text-small text-muted">{event.facility}</p>
        )}

        {event.highlights.length > 0 && (
          <dl className="mt-3 space-y-1">
            {event.highlights.slice(0, 2).map((h, i) => (
              <div key={`${h.key}-${i}`} className="flex items-baseline gap-2 text-small">
                <dt className="shrink-0 text-muted">{td(`fields.${h.key}`)}</dt>
                <dd className="min-w-0 truncate text-figure font-semibold text-ink">
                  {h.value}
                  {h.unit ? ` ${h.unit}` : ''}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <SourceInformationBadge
              source={
                event.source === 'doctorEntered'
                  ? 'doctorEntered'
                  : conflict
                    ? 'conflict'
                    : event.status === 'confirmed'
                      ? 'patientConfirmed'
                      : 'aiExtracted'
              }
            />
            <StatusBadge status={event.status} />
          </div>
          <ChevronRight
            className="size-4 text-faint transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-teal-700"
            aria-hidden="true"
          />
        </div>
      </button>
    </li>
  )
}
