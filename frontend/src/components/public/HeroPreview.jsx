import { FileText, FlaskConical, Lock, Pill, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { ConflictNotice } from '@/features/health/components/ConflictNotice'
import { GapMarker } from '@/features/health/components/GapMarker'
import { TimelineEventRow } from '@/features/health/components/TimelineEventRow'
import { formatDate, formatMonthYear } from '@/lib/date/format'

// Static product illustration shown on the public marketing homepage only.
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
    <div className="rounded-lg border border-conflict-line bg-surface px-3 py-2 shadow-xs">
      <p className="text-caption font-semibold text-muted">{label}</p>
      <p className="text-figure text-small font-bold text-navy-900">{value}</p>
    </div>
  )
}

/**
 * Layered floating product showcase built from MedPass's real timeline components.
 */
export function HeroPreview() {
  const { t, i18n } = useTranslation('public')
  const { t: th } = useTranslation('health')
  const lang = i18n.language
  const { medication, hemoglobin, gaps } = previewIllustration

  return (
    <div className="relative mx-auto w-full max-w-xl">
      {/* Ambient soft glow behind the product showcase */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-teal-200/45 via-transparent to-navy-900/10 blur-2xl"
      />

      {/* Main App Window Card */}
      <figure
        aria-label={t('preview.window')}
        className="relative overflow-hidden rounded-2xl border border-navy-900/10 bg-surface shadow-pop ring-1 ring-white/80"
      >
        {/* Refined App Chrome Bar */}
        <figcaption className="flex items-center justify-between gap-3 border-b border-line bg-gradient-to-r from-navy-900 to-navy-800 px-5 py-3.5 text-white">
          <div className="flex items-center gap-3">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="size-2.5 rounded-full bg-white/25" />
              <span className="size-2.5 rounded-full bg-white/25" />
              <span className="size-2.5 rounded-full bg-teal-400/80" />
            </span>
            <span className="text-small font-bold tracking-tight text-white">
              {t('preview.heading')}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-caption font-semibold text-teal-100">
            <Lock className="size-3" aria-hidden="true" />
            {t('preview.patient')}
          </span>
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

      {/* Subtle Floating Secondary Pill (Desktop Only) */}
      <div
        aria-hidden="true"
        className="mv-float pointer-events-none absolute -top-5 -right-5 hidden items-center gap-2.5 rounded-xl border border-line bg-surface/95 px-3.5 py-2.5 shadow-raised backdrop-blur xl:flex"
      >
        <span className="grid size-8 place-items-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-teal-600/20">
          <ShieldCheck className="size-4" />
        </span>
        <div>
          <p className="text-[0.6875rem] font-semibold tracking-wider text-muted uppercase">
            {t('preview.events.bloodReport')}
          </p>
          <p className="text-figure text-small font-bold text-navy-900">
            {t('preview.detail.hemoglobinValue')}
          </p>
        </div>
      </div>

      {/* Subtle Floating Bottom Status Chip (Desktop Only) */}
      <div
        aria-hidden="true"
        className="mv-float-delayed pointer-events-none absolute -bottom-4 -left-5 hidden items-center gap-2 rounded-full border border-teal-600/25 bg-surface/95 px-3.5 py-2 text-caption font-semibold text-teal-800 shadow-raised backdrop-blur xl:flex"
      >
        <span className="size-2 rounded-full bg-teal-500" />
        {t('home.hero.trust3')}
      </div>
    </div>
  )
}
