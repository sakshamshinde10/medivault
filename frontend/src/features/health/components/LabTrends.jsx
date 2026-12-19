import { useState } from 'react'
import { ArrowDown, ArrowUp, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, formatNumber } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'
import { LabChart } from './LabChart'

const positionOf = (value, { low, high }) =>
  value < low ? 'below' : value > high ? 'above' : 'within'

const icons = { below: ArrowDown, above: ArrowUp, within: Check }

/** One chart per test, with the value always read against its reference range. */
export function LabTrends({ labs }) {
  const { t, i18n } = useTranslation('timeline')
  const { t: td } = useTranslation('documents')
  const [selected, setSelected] = useState(labs[0]?.key)
  const lab = labs.find((l) => l.key === selected) ?? labs[0]
  if (!lab) return null

  const latest = lab.readings[lab.readings.length - 1]
  const position = positionOf(latest.value, lab.reference)
  const PositionIcon = icons[position]
  const name = td(`fields.${lab.key}`)
  const unit = lab.unit ?? ''

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('labs.title')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div role="group" aria-label={t('labs.choose')} className="flex flex-wrap gap-1.5">
          {labs.map((l) => (
            <button
              key={l.key}
              type="button"
              aria-pressed={l.key === lab.key}
              onClick={() => setSelected(l.key)}
              className={cn(
                'min-h-11 rounded-md border px-3 text-small font-semibold transition-colors md:min-h-9',
                l.key === lab.key
                  ? 'border-teal-600 bg-teal-50 text-teal-800'
                  : 'border-line bg-surface text-body hover:bg-subtle',
              )}
            >
              {td(`fields.${l.key}`)}
            </button>
          ))}
        </div>

        <div>
          <p className="text-caption font-semibold text-muted">{t('labs.latest')}</p>
          <p className="text-figure">
            <span className="text-h2 font-bold text-ink">
              {formatNumber(latest.value, i18n.language, { maximumFractionDigits: 2 })}
            </span>{' '}
            <span className="text-small text-muted">{unit}</span>
          </p>
          <p
            className={cn(
              'mt-1 inline-flex items-center gap-1.5 text-small font-semibold',
              position === 'within' ? 'text-success-fg' : 'text-warning-fg',
            )}
          >
            <PositionIcon className="size-4" aria-hidden="true" />
            {t(`labs.position.${position}`)}
          </p>
          <p className="text-figure text-small text-muted">
            {t('labs.reference', { ...lab.reference, unit })}
          </p>
        </div>

        {lab.readings.length > 1 ? (
          <LabChart
            readings={lab.readings}
            reference={lab.reference}
            unit={unit}
            label={t('labs.chartLabel', { name })}
          />
        ) : (
          <p className="text-small text-muted">{t('labs.needTwo')}</p>
        )}

        <table className="sr-only">
          <caption>{t('labs.tableCaption', { name })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('labs.date')}</th>
              <th scope="col">{t('labs.value')}</th>
            </tr>
          </thead>
          <tbody>
            {lab.readings.map((r) => (
              <tr key={`${r.documentId}-${r.date}`}>
                <td>{formatDate(r.date, i18n.language)}</td>
                <td>
                  {r.value} {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {lab.readings.some((r) => !r.verified) && (
          <p className="text-caption text-muted">{t('labs.unverifiedNote')}</p>
        )}
        <p className="text-caption text-muted">{t('labs.disclaimer')}</p>
      </CardContent>
    </Card>
  )
}
