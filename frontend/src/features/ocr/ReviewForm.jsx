import { useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleDashed, Plus, RefreshCw, XCircle } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'
import { useRereadLineMutation, useSaveOcrReviewMutation } from './ocrApi'

const HEADER = ['doctorName', 'facility', 'date', 'patientName', 'followUp']
const MEDICINE = ['name', 'strength', 'dosage', 'frequency', 'duration', 'instructions']
const UNCERTAIN = ['conflict', 'ambiguous', 'unreadable']
const LOOK = {
  agree: { icon: CheckCircle2, tone: 'text-success-fg' },
  single: { icon: CircleDashed, tone: 'text-warning-fg' },
  ambiguous: { icon: AlertTriangle, tone: 'text-warning-fg' },
  conflict: { icon: XCircle, tone: 'text-conflict-fg' },
  unreadable: { icon: XCircle, tone: 'text-conflict-fg' },
  absent: { icon: CircleDashed, tone: 'text-muted' },
}

// An uncertain reading is never filled in for the patient: they type or pick it themselves.
const initial = (field) =>
  field.review?.status === 'reviewed'
    ? (field.review.value ?? '')
    : ['agree', 'single'].includes(field.status)
      ? (field.value ?? '')
      : ''

function Field({ id, label, field, value, onChange, onFocus }) {
  const { t } = useTranslation('ocr')
  const reviewed = field.review?.status === 'reviewed'
  const look = LOOK[field.status]
  const Icon = look.icon
  const options = [...new Set((field.candidates ?? []).map((c) => c.value))]
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <label htmlFor={id} className="text-small font-semibold text-ink">
          {label}
        </label>
        <span
          className={cn('inline-flex items-center gap-1 text-caption font-semibold', look.tone)}
        >
          <Icon className="size-3.5" aria-hidden="true" />
          {t(`status.${field.status}`)}
          {reviewed && (
            <span className="text-muted"> · {t(`outcome.${field.review.outcome}`)}</span>
          )}
        </span>
      </div>
      <Input
        id={id}
        value={value}
        maxLength={300}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={UNCERTAIN.includes(field.status) ? t('review.leaveBlank') : ''}
        className={cn(
          'mt-1',
          ['conflict', 'unreadable'].includes(field.status) && !value && 'border-conflict-line',
        )}
      />
      {field.value && value !== field.value && (
        <p className="mt-1 text-caption text-muted">{t('review.readAs', { value: field.value })}</p>
      )}
      {(field.status === 'conflict' || field.status === 'ambiguous') && options.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-caption text-muted">{t('review.possible')}</span>
          {options.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onChange(option)}
              className="min-h-9 rounded-full border border-line-strong px-3 text-caption font-semibold text-ink hover:border-teal-600 hover:bg-teal-50"
            >
              {option}
            </button>
          ))}
        </div>
      )}
      {field.flags?.map((flag) => (
        <p key={flag} className="mt-1 text-caption font-semibold text-conflict-fg">
          {t(`flags.${flag}`)}
        </p>
      ))}
    </div>
  )
}

const card = 'rounded-xl border border-line bg-surface p-4 md:p-5'
const blank = () => ({ status: 'absent', candidates: [] })

export function ReviewForm({ documentId, result, onSelect }) {
  const { t } = useTranslation('ocr')
  const dispatch = useDispatch()
  const [save, { isLoading }] = useSaveOcrReviewMutation()
  const [reread, { isLoading: rereading }] = useRereadLineMutation()
  const [header, setHeader] = useState(() =>
    Object.fromEntries(HEADER.map((k) => [k, initial(result.header[k])])),
  )
  const [diagnosis, setDiagnosis] = useState(() => result.diagnosis.map(initial))
  const [labTests, setLabTests] = useState(() => result.labTests.map(initial))
  const [medicines, setMedicines] = useState(() =>
    result.medicines.map((m) => ({
      source: m,
      remove: Boolean(m.removed),
      values: Object.fromEntries(MEDICINE.map((k) => [k, initial(m.fields[k])])),
    })),
  )

  const update = (index, patch) =>
    setMedicines((list) => list.map((m, i) => (i === index ? { ...m, ...patch } : m)))
  const add = (name = '') =>
    setMedicines((list) => [
      ...list,
      {
        source: {
          id: null,
          rawLine: '',
          box: null,
          fields: Object.fromEntries(MEDICINE.map((k) => [k, blank()])),
        },
        remove: false,
        values: Object.fromEntries(MEDICINE.map((k) => [k, k === 'name' ? name : ''])),
      },
    ])

  const uncertain = result.medicines.some((m) =>
    ['name', 'strength', 'dosage', 'frequency'].some((k) => UNCERTAIN.includes(m.fields[k].status)),
  )
  const orNull = (v) => v.trim() || null

  const submit = async (event) => {
    event.preventDefault()
    try {
      await save({
        documentId,
        header: Object.fromEntries(HEADER.map((k) => [k, orNull(header[k])])),
        diagnosis: diagnosis.map(orNull),
        labTests: labTests.map(orNull),
        medicines: medicines.map((m) => ({
          id: m.source.id,
          remove: m.remove,
          ...Object.fromEntries(MEDICINE.map((k) => [k, orNull(m.values[k])])),
        })),
      }).unwrap()
      dispatch(toastAdded({ tone: 'success', title: t('review.saved') }))
    } catch {
      dispatch(toastAdded({ tone: 'error', title: t('review.saveFailed') }))
    }
  }

  const readAgain = (medicineId) =>
    reread({ documentId, medicineId })
      .unwrap()
      .catch((err) =>
        dispatch(
          toastAdded({
            tone: 'error',
            title: t(
              err?.data?.code === 'REREAD_LIMIT' ? 'review.rereadLimit' : 'review.rereadFailed',
            ),
          }),
        ),
      )

  return (
    <form onSubmit={submit} className="space-y-4">
      {uncertain && (
        <p
          role="note"
          className="rounded-md border border-warning-line bg-warning-bg px-4 py-3 text-small text-warning-fg"
        >
          {t('review.confirmWithDoctor')}
        </p>
      )}

      <section className={card}>
        <h2 className="text-h4">{t('review.medicines')}</h2>
        {medicines.length === 0 && (
          <p className="mt-2 text-body text-muted">{t('review.noMedicines')}</p>
        )}
        <ol className="mt-3 space-y-5">
          {medicines.map((m, index) => (
            <li key={m.source.id ?? `new-${index}`} className="rounded-lg border border-line p-3">
              <fieldset>
                <legend className="px-1 text-small font-bold text-ink">
                  {t('review.medicine', { number: index + 1 })}
                </legend>
                {m.source.rawLine && (
                  <p className="text-caption text-muted">
                    {t('review.written')}: <span className="font-mono">{m.source.rawLine}</span>
                  </p>
                )}
                {m.source.ocrLine && (
                  <p className="text-caption text-muted">
                    {t('review.ocrSaw')}: <span className="font-mono">{m.source.ocrLine}</span>
                  </p>
                )}
                {!m.remove && (
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {MEDICINE.map((key) => (
                      <Field
                        key={key}
                        id={`med-${index}-${key}`}
                        label={t(`fields.${key}`)}
                        field={m.source.fields[key]}
                        value={m.values[key]}
                        onFocus={() => onSelect(m.source)}
                        onChange={(v) => update(index, { values: { ...m.values, [key]: v } })}
                      />
                    ))}
                  </div>
                )}
                {m.source.dictionary?.candidates.length > 0 && (
                  <p className="mt-2 text-caption text-muted">
                    {t(`dictionary.${m.source.dictionary.match}`)}:{' '}
                    {m.source.dictionary.candidates
                      .map((c) => (c.name === c.generic ? c.name : `${c.name} (${c.generic})`))
                      .join(', ')}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="flex min-h-9 items-center gap-2 text-small text-muted">
                    <input
                      type="checkbox"
                      checked={m.remove}
                      onChange={(e) => update(index, { remove: e.target.checked })}
                    />
                    {t('review.notAMedicine')}
                  </label>
                  {m.source.box && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelect(m.source)}
                    >
                      {t('review.showOnPage')}
                    </Button>
                  )}
                  {m.source.box &&
                    MEDICINE.some((k) => UNCERTAIN.includes(m.source.fields[k].status)) && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={rereading}
                        onClick={() => readAgain(m.source.id)}
                      >
                        <RefreshCw aria-hidden="true" />
                        {t('review.readAgain')}
                      </Button>
                    )}
                </div>
              </fieldset>
            </li>
          ))}
        </ol>
        {result.missedLines.length > 0 && (
          <div className="mt-4 rounded-lg border border-warning-line bg-warning-bg p-3">
            <p className="text-small font-semibold text-warning-fg">{t('review.missed')}</p>
            <ul className="mt-1 space-y-1">
              {result.missedLines.map((line, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-caption text-ink">{line.text}</span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => add()}>
                    {t('review.addThis')}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => add()}>
          <Plus aria-hidden="true" />
          {t('review.addMedicine')}
        </Button>
      </section>

      <section className={card}>
        <h2 className="text-h4">{t('review.details')}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {HEADER.map((key) => (
            <Field
              key={key}
              id={`header-${key}`}
              label={t(`fields.${key}`)}
              field={result.header[key]}
              value={header[key]}
              onFocus={() => onSelect(result.header[key])}
              onChange={(v) => setHeader((h) => ({ ...h, [key]: v }))}
            />
          ))}
          {result.diagnosis.map((field, i) => (
            <Field
              key={`dx-${i}`}
              id={`dx-${i}`}
              label={t('fields.diagnosis')}
              field={field}
              value={diagnosis[i]}
              onFocus={() => onSelect(field)}
              onChange={(v) => setDiagnosis((l) => l.map((x, j) => (j === i ? v : x)))}
            />
          ))}
          {result.labTests.map((field, i) => (
            <Field
              key={`lab-${i}`}
              id={`lab-${i}`}
              label={t('fields.labTest')}
              field={field}
              value={labTests[i]}
              onFocus={() => onSelect(field)}
              onChange={(v) => setLabTests((l) => l.map((x, j) => (j === i ? v : x)))}
            />
          ))}
        </div>
      </section>

      <p className="text-small text-muted">{t('review.notClinical')}</p>
      <Button type="submit" size="lg" loading={isLoading}>
        <CheckCircle2 aria-hidden="true" />
        {result.reviewedAt ? t('review.saveAgain') : t('review.save')}
      </Button>
    </form>
  )
}
