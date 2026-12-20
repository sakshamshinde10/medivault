import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useTranslation } from 'react-i18next'
import { Card, CardContent } from '@/components/ui/card'
import { formatDate } from '@/lib/date/format'
import { OriginalLink } from './PatientOverview'

/*
 * Values come only from uploaded reports. The reference range is shown only when the report
 * itself printed one; nothing is invented, so there are no range bands on the chart.
 */
export function LabTrends({ labs, shareId }) {
  const { t, i18n } = useTranslation('clinic')
  const { t: td } = useTranslation('documents')
  const lang = i18n.language

  return (
    <Card>
      <CardContent>
        <h3 className="text-h4">{t('labs.title')}</h3>
        <p className="mt-1 text-small text-muted">{t('labs.note')}</p>
        {labs.length === 0 ? (
          <p className="mt-3 text-body text-muted">{t('labs.none')}</p>
        ) : (
          <div className="mt-4 space-y-8">
            {labs.map((lab) => {
              const name = td(`fields.${lab.key}`)
              const unit = lab.readings.at(-1).unit
              const points = lab.readings.map((r) => ({ ...r, label: formatDate(r.date, lang) }))
              const c = lab.comparison
              return (
                <section key={lab.key} aria-labelledby={`lab-${lab.key}`}>
                  <h4 id={`lab-${lab.key}`} className="text-body font-semibold text-ink">
                    {name}
                    {unit && <span className="font-normal text-muted"> ({unit})</span>}
                  </h4>
                  {c ? (
                    <p className="mt-0.5 text-body text-small">
                      {t('labs.change', {
                        from: c.from.value,
                        to: c.to.value,
                        delta: `${c.delta > 0 ? '+' : ''}${c.delta}`,
                        date: formatDate(c.from.date, lang),
                      })}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-small text-muted">{t('labs.single')}</p>
                  )}
                  {points.length > 1 && (
                    <div
                      role="img"
                      aria-label={t('labs.chartLabel', { name })}
                      className="mt-2 h-40 w-full"
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                          <CartesianGrid stroke="var(--color-line)" vertical={false} />
                          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                          <YAxis domain={['auto', 'auto']} tick={{ fontSize: 12 }} width={40} />
                          <Tooltip />
                          <Line
                            type="monotone"
                            dataKey="value"
                            stroke="var(--color-teal-700)"
                            strokeWidth={2}
                            dot={{ r: 4 }}
                            isAnimationActive={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-left text-small">
                      <caption className="sr-only">{name}</caption>
                      <thead className="text-muted">
                        <tr>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">
                            {t('labs.date')}
                          </th>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">
                            {t('labs.value')}
                          </th>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">
                            {t('labs.reference')}
                          </th>
                          <th scope="col" className="py-1.5 pr-3 font-semibold">
                            {t('labs.source')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {[...lab.readings].reverse().map((r) => (
                          <tr key={`${r.documentId}-${r.date}`}>
                            <td className="py-2 pr-3">{formatDate(r.date, lang)}</td>
                            <td className="py-2 pr-3 font-semibold text-ink">
                              {r.value} {r.unit}
                              {r.position && (
                                <span className="ml-2 font-normal text-muted">
                                  {t(`labs.position.${r.position}`)}
                                </span>
                              )}
                            </td>
                            <td className="py-2 pr-3">{r.reference || t('labs.noReference')}</td>
                            <td className="py-2 pr-3">
                              <OriginalLink
                                shareId={shareId}
                                documentId={r.documentId}
                                label={r.documentTitle}
                              />
                              {!r.verified && (
                                <span className="ml-1 text-caption text-warning-fg">
                                  {t('labs.unverified')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
