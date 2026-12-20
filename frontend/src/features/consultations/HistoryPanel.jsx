import { useTranslation } from 'react-i18next'
import { SourceBadge } from '@/components/shared/ClinicStatus'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/date/format'

/**
 * Authorised history beside the notes. Every line says where it came from, so a doctor can tell
 * what the patient reported from what a lab report or an AI extraction produced.
 */
export function HistoryPanel({ overview, isLoading }) {
  const { t, i18n } = useTranslation('clinic')
  const { t: td } = useTranslation('documents')
  if (isLoading) return <Skeleton className="h-80 w-full" aria-busy="true" />
  if (!overview) return null
  const lang = i18n.language
  const block = (title, items) => (
    <section className="mt-4 first:mt-0">
      <h3 className="text-eyebrow text-muted">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-1 text-small text-muted">{t('overview.none')}</p>
      ) : (
        <ul className="mt-1 space-y-1.5">
          {items.map((i) => (
            <li key={i.key} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-small">
              <span className="font-semibold text-ink">{i.name}</span>
              {i.meta && <span className="text-muted">{i.meta}</span>}
              {i.source && <SourceBadge source={i.source} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <Card>
      <CardContent>
        <h2 className="text-h4">{t('consultations.history')}</h2>
        <p className="mt-1 text-small text-muted">{t('consultations.historyNote')}</p>
        <div className="mt-4">
          {block(
            t('overview.allergies'),
            overview.allergies.map((a, i) => ({ key: `a${i}`, name: a.name, source: a.source })),
          )}
          {block(
            t('overview.conditions'),
            overview.conditions.map((c, i) => ({ key: `c${i}`, name: c.name, source: c.source })),
          )}
          {block(
            t('overview.medicines'),
            overview.medications.map((m, i) => ({
              key: `m${i}`,
              name: m.name,
              meta: m.doses?.at(-1)?.dose,
              source: m.source === 'document' ? (m.doses?.at(-1)?.source ?? 'document') : m.source,
            })),
          )}
          {block(
            t('labs.title'),
            overview.labs.map((l) => {
              const last = l.readings.at(-1)
              return {
                key: l.key,
                name: td(`fields.${l.key}`),
                meta: `${last.value} ${last.unit ?? ''} · ${formatDate(last.date, lang)}`,
                source: last.verified ? 'patientConfirmed' : 'aiExtracted',
              }
            }),
          )}
        </div>
      </CardContent>
    </Card>
  )
}
