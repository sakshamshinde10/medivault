import { AlertTriangle, Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { formatDate } from '@/lib/date/format'
import { CitationChips } from './CitationChips'

function Lab({ data }) {
  const { t, i18n } = useTranslation('assistant')
  const { t: td } = useTranslation('documents')
  const lang = i18n.language
  return (
    <>
      <p>{t('answers.lab.intro', { name: td(`fields.${data.key}`) })}</p>
      <ul className="my-2 space-y-0.5 text-figure">
        {data.readings.map((r) => (
          <li key={`${r.documentId}-${r.date}`} className="font-semibold text-ink">
            {formatDate(r.date, lang)}: {r.value} {data.unit}
          </li>
        ))}
      </ul>
      <p>{t(`answers.lab.latest.${data.position}`, { ...data.reference, unit: data.unit })}</p>
      <p className="mt-1 text-muted">{t('answers.lab.advice')}</p>
    </>
  )
}

function Medication({ data }) {
  const { t, i18n } = useTranslation('assistant')
  return (
    <>
      {data.medications.map((m) => (
        <div key={m.name} className="mb-2 last:mb-0">
          <p>{t('answers.medication.intro', { name: m.name })}</p>
          <ul className="my-2 space-y-0.5">
            {m.doses.map((d) => (
              <li key={d.documentId} className="font-semibold text-ink">
                <span className="text-figure">{d.value}</span>
                <span className="font-normal text-muted">
                  {' '}
                  · {d.title} · {formatDate(d.date, i18n.language)}
                </span>
                {m.currentDocumentId === d.documentId && (
                  <span className="ml-2 text-success-fg">{t('answers.medication.current')}</span>
                )}
              </li>
            ))}
          </ul>
          {m.conflict && <p className="text-conflict-fg">{t('answers.medication.conflict')}</p>}
        </div>
      ))}
    </>
  )
}

function Allergy({ data }) {
  const { t } = useTranslation('assistant')
  return (
    <>
      <p>{t('answers.allergy.intro')}</p>
      <ul className="my-2 space-y-0.5">
        {data.allergies.map((a) => (
          <li key={a.id} className="font-semibold text-ink">
            {a.substance}
            {a.reaction && (
              <span className="font-normal text-muted">
                {' '}
                · {t(`reactions.${a.reaction}`, { defaultValue: a.reaction })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

function Condition({ data }) {
  const { t, i18n } = useTranslation('assistant')
  return (
    <>
      <p>{t('answers.condition.intro')}</p>
      <ul className="my-2 space-y-0.5">
        {data.conditions.map((c) => (
          <li key={`${c.documentId}-${c.name}`} className="font-semibold text-ink">
            {c.name}
            <span className="font-normal text-muted">
              {' '}
              · {c.title} · {formatDate(c.date, i18n.language)}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

// A written answer found in the patient's documents; the server has checked it against its sources.
function Text({ data }) {
  return <p>{data.answer}</p>
}

const bodies = {
  lab: Lab,
  medication: Medication,
  allergy: Allergy,
  condition: Condition,
  text: Text,
}

/** Renders a structured answer in the active language, with its uncertainty and its sources. */
export function AnswerView({ result }) {
  const { t } = useTranslation('assistant')
  const Body = bodies[result.type]

  if (result.type === 'notFound') {
    return (
      <p className="flex items-start gap-2">
        <Info className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
        <span>{t('answers.notFound')}</span>
      </p>
    )
  }

  return (
    <div>
      {result.uncertain && (
        <Badge tone={result.uncertain === 'conflict' ? 'conflict' : 'warning'} className="mb-2">
          <AlertTriangle aria-hidden="true" />
          {t(`uncertain.${result.uncertain}`)}
        </Badge>
      )}
      <Body data={result.data} />
      <CitationChips citations={result.citations} />
    </div>
  )
}
