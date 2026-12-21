import { useEffect, useState } from 'react'
import { AlertTriangle, CircleHelp, ClipboardCheck, ShieldQuestion, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import {
  useSearchMedicinesQuery,
  useSmartMedicineReviewMutation,
} from '@/features/doctor/doctorApi'

/** Fast catalogue autocomplete as a datalist; a plain lookup, no AI. */
export function MedicineSuggestions({ id, query }) {
  const [debounced, setDebounced] = useState(query)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 200)
    return () => clearTimeout(timer)
  }, [query])
  const { data } = useSearchMedicinesQuery(debounced, { skip: (debounced ?? '').length < 2 })
  return (
    <datalist id={id}>
      {(data ?? []).flatMap((m) => [
        <option key={m.generic} value={m.generic}>
          {m.brands.join(', ')}
        </option>,
        ...m.brands.map((b) => (
          <option key={`${m.generic}-${b}`} value={b}>
            {m.generic}
          </option>
        )),
      ])}
    </datalist>
  )
}

const VERDICT_META = {
  potentially_appropriate: {
    label: 'Potentially appropriate',
    tone: 'border-success-line bg-success-bg text-success-fg',
    icon: ClipboardCheck,
  },
  review_required: {
    label: 'Review required',
    tone: 'border-warning-line bg-warning-bg text-warning-fg',
    icon: CircleHelp,
  },
  potential_safety_concern: {
    label: 'Potential safety concern',
    tone: 'border-conflict-line bg-conflict-bg text-conflict-fg',
    icon: AlertTriangle,
  },
}

function List({ title, items }) {
  if (!items?.length) return null
  return (
    <div className="mt-2">
      <p className="text-small font-semibold text-ink">{title}</p>
      <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-body text-small">
        {items.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Smart Prescription AI clinical decision support for one medicine.
 * Combines deterministic catalogue + optional RxNorm/openFDA checks with Gemini reasoning.
 * Never replaces the doctor's judgement and never auto-prescribes or auto-swaps medicines.
 */
export function MedicineReview({ shareId, name, medicineDetails, diagnosis, others, patientContext }) {
  const { t } = useTranslation('clinic')
  const [run, { data, isLoading, isError, originalArgs }] = useSmartMedicineReviewMutation()
  const stale = data && originalArgs && originalArgs.medicine !== name
  const meta = data
    ? (VERDICT_META[data.verdict] ?? {
        label: 'Review required',
        tone: 'border-info-line bg-info-bg text-info-fg',
        icon: ShieldQuestion,
      })
    : null
  const Icon = meta?.icon

  return (
    <div className="sm:col-span-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={isLoading}
        disabled={!name?.trim()}
        onClick={() =>
          run({
            ...(shareId ? { shareId } : {}),
            medicine: name,
            medicineDetails,
            diagnosis,
            others,
            patientContext,
          })
        }
      >
        <Sparkles aria-hidden="true" />
        Smart Review
      </Button>
      {isError && (
        <p role="alert" className="mt-2 text-small text-conflict-fg">
          {t('review.failed')}
        </p>
      )}
      {data && !stale && (
        <section
          aria-label="Smart Prescription Review"
          className={cn('mt-3 rounded-lg border p-3.5', meta.tone)}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-body font-semibold">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {meta.label}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {data.evidenceScore && (
                <span
                  title={(data.evidenceScore.factors ?? []).join(' • ') || 'All checks covered'}
                  className={cn(
                    'rounded-full border bg-white/80 px-2 py-0.5 text-caption font-semibold',
                    data.evidenceScore.level === 'high'
                      ? 'border-success-line text-success-fg'
                      : data.evidenceScore.level === 'medium'
                        ? 'border-warning-line text-warning-fg'
                        : 'border-conflict-line text-conflict-fg',
                  )}
                >
                  Check coverage: {data.evidenceScore.value}/100
                </span>
              )}
              <span className="rounded-full border border-current/25 bg-white/70 px-2 py-0.5 text-caption font-semibold">
                {data.aiEnhanced ? 'AI-assisted + reference check' : 'Reference check only'}
              </span>
            </div>
          </div>
          <div className="text-ink">
            {data.aiSummary && <p className="mt-2 text-small font-medium">{data.aiSummary}</p>}
            <p className="mt-1.5 text-small">{data.diagnosis?.text}</p>
            {data.aiUnavailable && (
              <p className="mt-1.5 text-caption text-warning-fg">
                AI analysis was temporarily unavailable; showing deterministic reference checks only.
              </p>
            )}
            <List title="What was checked" items={data.checked} />
            <List title={t('review.allergy')} items={(data.allergy ?? []).map((a) => a.note)} />
            <List
              title={t('review.interactions')}
              items={(data.interactions ?? []).map(
                (i) => `${i.with} (${t(`review.severity.${i.severity}`)}): ${i.note}`,
              )}
            />
            <List
              title={t('review.contraindications')}
              items={(data.contraindications ?? []).map((c) => c.note)}
            />
            <List title={t('review.duplicates')} items={(data.duplicates ?? []).map((d) => d.note)} />
            <List title="Additional concerns" items={data.aiConcerns} />
            <List
              title="Missing information"
              items={data.missingInformation?.length ? data.missingInformation : data.missing}
            />
            <List title="Suggested next steps" items={data.nextSteps} />
            <List title={t('review.warnings')} items={data.warnings} />
            {data.evidence?.length > 0 && (
              <div className="mt-2">
                <p className="text-small font-semibold">{t('review.evidence')}</p>
                <ul className="mt-0.5 space-y-1 text-small">
                  {data.evidence.map((e, i) => (
                    <li key={i}>
                      {e.text} <span className="text-caption text-muted">({e.source})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(data.aiAlternatives?.length > 0 || data.alternatives?.length > 0) && (
              <div className="mt-2">
                <p className="text-small font-semibold">
                  Alternative options to consider (doctor approval required)
                </p>
                <ul className="mt-1 space-y-1.5 text-small">
                  {(data.aiAlternatives ?? []).map((a) => (
                    <li key={a.activeIngredient} className="rounded-md bg-white/60 px-2.5 py-1.5">
                      <strong>{a.activeIngredient}</strong>{' '}
                      <span className="text-caption text-muted">(AI suggestion · unverified)</span>
                      {a.reason && <span className="block">{a.reason}</span>}
                      {a.safetyConsiderations && (
                        <span className="block text-caption text-muted">
                          Safety: {a.safetyConsiderations}
                        </span>
                      )}
                    </li>
                  ))}
                  {!data.aiAlternatives?.length &&
                    (data.alternatives ?? []).map((a) => (
                      <li key={a.generic} className="rounded-md bg-white/60 px-2.5 py-1.5">
                        <strong>{a.generic}</strong> · {a.reason}
                        {a.warnings?.length > 0 && ` ${a.warnings.join(' ')}`}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            <p className="mt-3 text-caption text-muted">
              {data.references?.length > 0 && (
                <>
                  {t('review.sources')}: {data.references.map((r) => r.source).join('; ')}.{' '}
                </>
              )}
              Decision support only — not a guarantee of safety. The prescribing doctor remains
              responsible for final approval.
            </p>
          </div>
        </section>
      )}
    </div>
  )
}
