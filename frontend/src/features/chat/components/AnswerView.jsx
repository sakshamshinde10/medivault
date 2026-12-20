import { Info, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatDate, formatNumber } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'
import { CitationChips } from './CitationChips'

const B = { b: <strong className="font-semibold text-ink" /> }
const P = ({ className, ...props }) => <p className={cn('text-body', className)} {...props} />
const Items = ({ children }) => <ul className="mt-1.5 space-y-1.5">{children}</ul>
const Item = ({ children }) => (
  <li className="relative pl-4 before:absolute before:top-2.5 before:left-0 before:size-1.5 before:rounded-full before:bg-teal-600">
    {children}
  </li>
)

const round = (n) => Math.round(n * 100) / 100

function Lab({ result, compare }) {
  const { t, i18n } = useTranslation('assistant')
  const { t: td } = useTranslation('documents')
  const lang = i18n.language
  const { key, unit, reference, latest, previous, position } = result.data
  const name = td(`fields.${key}`).toLowerCase()
  const shared = {
    name,
    unit,
    value: latest.value,
    date: formatDate(latest.date, lang),
    low: reference.low,
    high: reference.high,
  }

  if (!compare) {
    return (
      <>
        <P>
          <Trans t={t} i18nKey="answers.lab.latest" values={shared} components={B} />
        </P>
        <P className="mt-2">{t(`answers.lab.${position}`, shared)}</P>
        <P className="mt-2 text-muted">
          {t(position === 'within' ? 'answers.lab.adviceIn' : 'answers.lab.adviceOut')}
        </P>
      </>
    )
  }
  if (!previous) {
    return (
      <P>
        <Trans t={t} i18nKey="answers.labCompare.single" values={shared} components={B} />
      </P>
    )
  }
  const diff = round(latest.value - previous.value)
  const direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'same'
  return (
    <>
      <P>
        <Trans
          t={t}
          i18nKey={`answers.labCompare.${direction}`}
          values={{
            ...shared,
            previous: previous.value,
            previousDate: formatDate(previous.date, lang),
            diff: formatNumber(Math.abs(diff), lang),
          }}
          components={B}
        />
      </P>
      <P className="mt-2">{t(`answers.labCompare.${position}`, shared)}</P>
      <P className="mt-2 text-muted">{t('answers.labCompare.caveat')}</P>
    </>
  )
}

function Medication({ result, conflictOnly }) {
  const { t, i18n } = useTranslation('assistant')
  const { medications } = result.data
  const anyConflict = medications.some((m) => m.conflict)
  if (conflictOnly && !anyConflict) return <P>{t('answers.medication.noConflict')}</P>
  return (
    <>
      {!conflictOnly && !anyConflict && <P>{t('answers.medication.intro')}</P>}
      {medications
        .filter((m) => !conflictOnly || m.conflict)
        .map((m) => (
          <div key={m.name} className="mt-2">
            <P className="font-semibold text-ink">
              {m.conflict ? t('answers.medication.conflictIntro', { name: m.name }) : m.name}
            </P>
            <Items>
              {m.doses.length === 0 && (
                <Item>
                  <span className="text-muted">{t('answers.medication.noDose')}</span>
                </Item>
              )}
              {m.doses.map((d) => (
                <Item key={d.documentId}>
                  <strong className="font-semibold text-ink">{d.value}</strong>
                  <span className="text-muted">
                    {' '}
                    · {d.title} · {formatDate(d.date, i18n.language)}
                  </span>
                  {m.currentDocumentId === d.documentId && (
                    <span className="ml-2 text-success-fg">
                      · {t('answers.medication.current')}
                    </span>
                  )}
                </Item>
              ))}
            </Items>
          </div>
        ))}
      {anyConflict && <P className="mt-3">{t('answers.medication.conflict')}</P>}
    </>
  )
}

function Allergy({ result }) {
  const { t } = useTranslation('assistant')
  return (
    <>
      <P>{t('answers.allergy.intro')}</P>
      <Items>
        {result.data.allergies.map((a) => (
          <Item key={a.id}>
            <strong className="font-semibold text-ink">{a.substance}</strong>
            {a.reaction && (
              <span className="text-muted">
                {' '}
                · {t(`reactions.${a.reaction}`, { defaultValue: a.reaction })}
              </span>
            )}
          </Item>
        ))}
      </Items>
    </>
  )
}

function Condition({ result }) {
  const { t, i18n } = useTranslation('assistant')
  return (
    <>
      <P>{t('answers.condition.intro')}</P>
      <Items>
        {result.data.conditions.map((c) => (
          <Item key={`${c.documentId}-${c.name}`}>
            <strong className="font-semibold text-ink">{c.name}</strong>
            <span className="text-muted">
              {' '}
              · {c.title} · {formatDate(c.date, i18n.language)}
            </span>
          </Item>
        ))}
      </Items>
      <P className="mt-2 text-muted">{t('answers.condition.note')}</P>
    </>
  )
}

function Report({ result }) {
  const { t, i18n } = useTranslation('assistant')
  const { t: td } = useTranslation('documents')
  const { document: doc, fields } = result.data
  const shown = fields.filter((f) => f.key !== 'reportDate').slice(0, 6)
  return (
    <>
      <P>
        <Trans
          t={t}
          i18nKey="answers.report.intro"
          values={{ title: doc.title, date: formatDate(doc.date, i18n.language) }}
          components={B}
        />
      </P>
      <Items>
        {shown.map((f) => (
          <Item key={f.key + f.value}>
            <span className="text-muted">{td(`fields.${f.key}`, { defaultValue: f.key })}: </span>
            <strong className="font-semibold text-ink">
              {f.value} {f.unit}
            </strong>
            {f.position && (
              <span className={f.position === 'within' ? 'text-success-fg' : 'text-warning-fg'}>
                {' '}
                · {t(`explain.position.${f.position}`)}
              </span>
            )}
          </Item>
        ))}
      </Items>
      <P className="mt-2 text-muted">{t('answers.report.more')}</P>
      <Button asChild variant="secondary" size="sm" className="mt-2">
        <Link to={`/app/documents/${doc.id}`}>{t('answers.report.open')}</Link>
      </Button>
    </>
  )
}

function Hospital({ result }) {
  const { t, i18n } = useTranslation('assistant')
  const visit = result.data.visits[0]
  return (
    <>
      <P>
        <Trans
          t={t}
          i18nKey="answers.hospital.found"
          values={{ title: visit.title, date: formatDate(visit.date, i18n.language) }}
          components={B}
        />{' '}
        {visit.facility && t('answers.hospital.at', { facility: visit.facility })}
      </P>
      <P className="mt-2 text-muted">{t('answers.hospital.note')}</P>
    </>
  )
}

function Records({ result }) {
  const { t, i18n } = useTranslation('assistant')
  const { total, latest, pending, processing } = result.data
  return (
    <>
      <P>
        <Trans
          t={t}
          i18nKey="answers.records.count"
          values={{
            count: total,
            title: latest.title,
            date: formatDate(latest.date, i18n.language),
          }}
          components={B}
        />
      </P>
      {pending.length > 0 ? (
        <>
          <P className="mt-2">{t('answers.records.pending', { count: pending.length })}</P>
          <Items>
            {pending.map((d) => (
              <Item key={d.id}>
                <Link
                  className="font-semibold text-teal-700 underline-offset-2 hover:underline"
                  to={`/app/documents/${d.id}`}
                >
                  {d.title}
                </Link>
                <span className="text-muted"> · {formatDate(d.date, i18n.language)}</span>
              </Item>
            ))}
          </Items>
        </>
      ) : (
        <P className="mt-2">{t('answers.records.none')}</P>
      )}
      {processing && <P className="mt-2 text-muted">{t('answers.records.processing')}</P>}
    </>
  )
}

function Missing({ result }) {
  const { t } = useTranslation('assistant')
  const { gaps, pending } = result.data
  return (
    <>
      {gaps.length > 0 ? (
        <>
          <P>{t('answers.missing.intro')}</P>
          <Items>
            {gaps.map((g) => (
              <Item key={g}>{t(`answers.missing.${g}`)}</Item>
            ))}
          </Items>
        </>
      ) : (
        <P>{t('answers.missing.none')}</P>
      )}
      {pending > 0 && <P className="mt-2">{t('answers.missing.pending', { count: pending })}</P>}
      {gaps.length > 0 && <P className="mt-2 text-muted">{t('answers.missing.how')}</P>}
    </>
  )
}

function Visit({ onNavigate }) {
  const { t } = useTranslation('assistant')
  return (
    <>
      <P>{t('answers.visit.body')}</P>
      <Button
        variant="secondary"
        size="sm"
        className="mt-2"
        onClick={() => onNavigate?.('summary')}
      >
        {t('answers.visit.open')}
      </Button>
    </>
  )
}

function NotFound({ result }) {
  const { t } = useTranslation('assistant')
  const { reason, topic } = result.data
  const hint =
    reason === 'notInRecords' || reason === 'noDocuments'
      ? t(`answers.notFound.${['bloodGroup', 'allergy'].includes(topic) ? topic : 'other'}`)
      : null
  return (
    <div className="flex items-start gap-2">
      <Info className="mt-1 size-4 shrink-0 text-muted" aria-hidden="true" />
      <div>
        <P>{t(`answers.notFound.${reason}`)}</P>
        {hint && <P className="mt-2 text-muted">{hint}</P>}
        {(reason === 'noDocuments' || reason === 'notInRecords') && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link to="/app/documents">{t('answers.upload')}</Link>
            </Button>
            {['bloodGroup', 'allergy'].includes(topic) && (
              <Button asChild variant="secondary" size="sm">
                <Link to="/app/profile">{t('answers.profile')}</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Body({ result, onNavigate }) {
  const { t } = useTranslation('assistant')
  switch (result.type) {
    case 'lab':
      return <Lab result={result} />
    case 'labCompare':
      return <Lab result={result} compare />
    case 'medication':
      return <Medication result={result} />
    case 'medicationConflict':
      return <Medication result={result} conflictOnly />
    case 'allergy':
      return <Allergy result={result} />
    case 'condition':
      return <Condition result={result} />
    case 'bloodGroup':
      return (
        <P>
          <Trans
            t={t}
            i18nKey="answers.bloodGroup.found"
            values={{ value: result.data.bloodGroup }}
            components={B}
          />
        </P>
      )
    case 'report':
      return <Report result={result} />
    case 'hospital':
      return <Hospital result={result} />
    case 'records':
      return <Records result={result} />
    case 'missing':
      return <Missing result={result} />
    case 'visit':
      return <Visit onNavigate={onNavigate} />
    case 'urgent':
      return (
        <P className="flex items-start gap-2 font-semibold text-conflict-fg">
          <TriangleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
          {t('answers.urgent')}
        </P>
      )
    case 'general':
      return (
        <>
          <p className="text-caption font-semibold tracking-wide text-muted uppercase">
            {t('answers.general.label')}
          </p>
          <P className="mt-1 whitespace-pre-line">{result.data.answer}</P>
        </>
      )
    case 'text':
      return <P className="whitespace-pre-line">{result.data.answer}</P>
    default:
      return <NotFound result={result} />
  }
}

/** One assistant reply as flowing text: the answer, a subtle verification note, then its sources. */
export function AnswerView({ result, onNavigate }) {
  const { t } = useTranslation('assistant')
  if (result.type === 'notFound' && result.data?.reason === 'unavailable') {
    return <NotFound result={result} />
  }
  if (result.type === 'general' && !result.data) {
    return <P>{t('answers.general.unavailable')}</P>
  }
  return (
    <div>
      <Body result={result} onNavigate={onNavigate} />
      {result.uncertain && (
        <p
          className={cn(
            'mt-3 flex items-start gap-1.5 text-small',
            result.uncertain === 'conflict' ? 'text-conflict-fg' : 'text-warning-fg',
          )}
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {t(`uncertain.${result.uncertain}`)}
        </p>
      )}
      <CitationChips citations={result.citations} />
    </div>
  )
}
