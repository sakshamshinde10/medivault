import { useEffect, useState } from 'react'
import { AlertTriangle, CircleHelp, ClipboardCheck, ShieldQuestion } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import { useReviewMedicineMutation, useSearchMedicinesQuery } from '@/features/doctor/doctorApi'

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

const TONE = {
  noIssue: 'border-success-line bg-success-bg text-success-fg',
  concern: 'border-conflict-line bg-conflict-bg text-conflict-fg',
  missing: 'border-warning-line bg-warning-bg text-warning-fg',
  review: 'border-info-line bg-info-bg text-info-fg',
}
const ICON = {
  noIssue: ClipboardCheck,
  concern: AlertTriangle,
  missing: CircleHelp,
  review: ShieldQuestion,
}

function List({ title, items }) {
  if (!items.length) return null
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
 * Decision support for one medicine. It lists what could be checked against the available data and
 * what could not. It never changes the prescription, and a quiet result is not proof of safety.
 */
export function MedicineReview({ shareId, name, diagnosis, others }) {
  const { t } = useTranslation('clinic')
  const [run, { data, isLoading, isError, originalArgs }] = useReviewMedicineMutation()
  const stale = data && originalArgs && originalArgs.medicine !== name
  const Icon = data ? ICON[data.status] : null

  return (
    <div className="sm:col-span-2">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={isLoading}
        disabled={!name?.trim() || !shareId}
        onClick={() => run({ shareId, medicine: name, diagnosis, others })}
      >
        <ClipboardCheck aria-hidden="true" />
        {t('review.check')}
      </Button>
      {isError && (
        <p role="alert" className="mt-2 text-small text-conflict-fg">
          {t('review.failed')}
        </p>
      )}
      {data && !stale && (
        <section
          aria-label={t('review.title')}
          className={cn('mt-3 rounded-lg border p-3', TONE[data.status])}
        >
          <p className="flex items-center gap-2 text-body font-semibold">
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {t(`review.status.${data.status}`)}
          </p>
          <div className="text-ink">
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t('review.categoriesLabel')}>
              {(data.categories ?? []).map((c) => (
                <li
                  key={c}
                  className="rounded-full border border-current/30 bg-white/60 px-2 py-0.5 text-caption font-semibold"
                >
                  {t(`review.category.${c}`)}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-small">{data.diagnosis.text}</p>
            <List title={t('review.allergy')} items={data.allergy.map((a) => a.note)} />
            <List
              title={t('review.interactions')}
              items={data.interactions.map(
                (i) => `${i.with} (${t(`review.severity.${i.severity}`)}): ${i.note}`,
              )}
            />
            <List
              title={t('review.contraindications')}
              items={data.contraindications.map((c) => c.note)}
            />
            <List title={t('review.duplicates')} items={data.duplicates.map((d) => d.note)} />
            <List title={t('review.missing')} items={data.missing} />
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
            {data.alternatives.length > 0 && (
              <div className="mt-2">
                <p className="text-small font-semibold">{t('review.alternatives')}</p>
                <ul className="mt-0.5 space-y-1 text-small">
                  {data.alternatives.map((a) => (
                    <li key={a.generic}>
                      <strong>{a.generic}</strong> · {a.reason}
                      {a.warnings.length > 0 && ` ${a.warnings.join(' ')}`}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-caption">{t('review.alternativesNote')}</p>
              </div>
            )}
            <p className="mt-3 text-caption">
              {t('review.sources')}: {data.references.map((r) => r.source).join('; ')}.{' '}
              {t('review.disclaimer')}
            </p>
          </div>
        </section>
      )}
    </div>
  )
}
