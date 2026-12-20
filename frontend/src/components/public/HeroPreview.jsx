import { FileText, FlaskConical, Pill } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { ConflictNotice } from '@/features/health/components/ConflictNotice'
import { GapMarker } from '@/features/health/components/GapMarker'
import { TimelineEventRow } from '@/features/health/components/TimelineEventRow'
import { formatDate, formatMonthYear } from '@/lib/date/format'

// Static illustration shown on the public marketing homepage only.
const previewIllustration = {
  hemoglobin: {
    readings: [{ date: '2026-01-12' }, { date: '2026-03-10' }],
  },
  medication: {
    prescription: { date: '2026-01-20' },
    discharge: { date: '2026-03-14' },
  },
  gaps: ['2026-02'],
}

function SourceChip({ label, value }) {
  return (
    <div className="rounded-sm border border-conflict-line bg-surface px-3 py-2">
      <p className="text-caption font-semibold text-muted">{label}</p>
      <p className="text-figure text-small font-semibold text-ink">{value}</p>
    </div>
  )
}

/**
 * The real timeline components, fed with the demo story. Doubles as the hero image
 * so the first thing a visitor sees is the product itself.
 */
export function HeroPreview() {
  const { t, i18n } = useTranslation('public')
  const { t: th } = useTranslation('health')
  const lang = i18n.language
  const { medication, hemoglobin, gaps } = previewIllustration

  return (
    <figure
      aria-label={t('preview.window')}
      className="overflow-hidden rounded-lg border border-line bg-surface shadow-raised"
    >
      <figcaption className="flex items-center justify-between border-b border-line bg-subtle px-5 py-3">
        <span className="text-small font-bold text-ink">{t('preview.heading')}</span>
        <span className="text-caption font-semibold text-muted">{t('preview.patient')}</span>
      </figcaption>

      <div className="space-y-5 p-5 md:p-6">
        <ConflictNotice
          title={t('preview.conflictTitle')}
          body={t('preview.conflictBody')}
          sources={
            <>
              <SourceChip
                label={`${t('preview.events.prescription')} · ${formatDate(medication.prescription.date, lang)}`}
                value={t('preview.detail.metformin500')}
              />
              <SourceChip
                label={`${t('preview.events.dischargeSummary')} · ${formatDate(medication.discharge.date, lang)}`}
                value={t('preview.detail.metformin250')}
              />
            </>
          }
          action={t('preview.conflictAction')}
        />

        <ol>
          <TimelineEventRow
            date={formatDate(medication.discharge.date, lang)}
            icon={FileText}
            title={t('preview.events.dischargeSummary')}
            detail={t('preview.detail.metformin250')}
            badge={<StatusBadge status="conflict" />}
          />
          <TimelineEventRow
            date={formatDate(hemoglobin.readings[1].date, lang)}
            icon={FlaskConical}
            title={t('preview.events.bloodReport')}
            detail={`${t('preview.detail.hemoglobinValue')} · ${t('preview.refRange')}`}
            badge={<StatusBadge status="needsReview" />}
          />
          <GapMarker>{th('gap', { month: formatMonthYear(`${gaps[0]}-15`, lang) })}</GapMarker>
          <TimelineEventRow
            date={formatDate(medication.prescription.date, lang)}
            icon={Pill}
            title={t('preview.events.prescription')}
            detail={t('preview.detail.metformin500')}
            badge={<StatusBadge status="confirmed" />}
          />
          <TimelineEventRow
            date={formatDate(hemoglobin.readings[0].date, lang)}
            icon={FlaskConical}
            title={t('preview.events.bloodReport')}
            detail={t('preview.detail.hemoglobinBaseline')}
            badge={<StatusBadge status="confirmed" />}
            last
          />
        </ol>
      </div>
    </figure>
  )
}
