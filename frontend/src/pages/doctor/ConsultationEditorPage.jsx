import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, CalendarPlus, FlaskConical, Lock, Pill, Printer, Save } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PrintBrand } from '@/components/clinic/PrintBrand'
import { ErrorState } from '@/components/feedback/ErrorState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useAmendConsultationMutation,
  useCreateConsultationMutation,
  useFinaliseConsultationMutation,
  useGetConsultationQuery,
  useUpdateConsultationMutation,
} from '@/features/consultations/consultationsApi'
import { HistoryPanel } from '@/features/consultations/HistoryPanel'
import { accessOutcome } from '@/features/doctor/accessOutcome'
import { useGetDoctorProfileQuery, useGetOverviewQuery } from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { FollowUpDialog } from '@/features/followUps/FollowUpDialog'
import { Field, Textarea } from '@/features/profile/components/fields'
import { formatDate, formatDateTime } from '@/lib/date/format'
import { amendSchema, consultationSchema, hasNotes } from '@/lib/validation/clinic'

const today = () => new Date().toISOString().slice(0, 10)
const blank = {
  visitDate: today(),
  complaint: '',
  observations: '',
  assessment: '',
  plan: '',
  referencedDocumentIds: [],
}
const NOTES = ['complaint', 'observations', 'assessment', 'plan']

function Amendments({ consultation }) {
  const { t, i18n } = useTranslation('clinic')
  const notify = useNotify()
  const [amend, { isLoading, error }] = useAmendConsultationMutation()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(amendSchema), defaultValues: { text: '', reason: '' } })
  const submit = handleSubmit(async (v) => {
    try {
      await amend({ id: consultation.id, ...v }).unwrap()
      notify(t('consultations.amended'))
      reset()
    } catch {
      /* shown below */
    }
  })
  return (
    <Card className="print:hidden">
      <CardContent>
        <h2 className="text-h4">{t('consultations.amendments')}</h2>
        <p className="mt-1 text-small text-muted">{t('consultations.amendNote')}</p>
        {consultation.amendments.length > 0 && (
          <ol className="mt-3 space-y-3">
            {consultation.amendments.map((a) => (
              <li key={a.id} className="rounded-md border border-line bg-subtle p-3">
                <p className="text-body">{a.text}</p>
                <p className="mt-1 text-small text-muted">
                  {t('consultations.because', { reason: a.reason })} ·{' '}
                  {formatDateTime(a.at, i18n.language)}
                </p>
              </li>
            ))}
          </ol>
        )}
        <form noValidate onSubmit={submit} className="mt-4 space-y-3">
          <Field
            id="am-text"
            label={t('consultations.correction')}
            error={errors.text && t(errors.text.message)}
          >
            <Textarea id="am-text" rows={3} invalid={Boolean(errors.text)} {...register('text')} />
          </Field>
          <Field
            id="am-reason"
            label={t('consultations.reason')}
            error={errors.reason && t(errors.reason.message)}
          >
            <Input id="am-reason" invalid={Boolean(errors.reason)} {...register('reason')} />
          </Field>
          <ApiErrorNotice error={error} />
          <Button type="submit" variant="secondary" loading={isLoading}>
            {t('consultations.addAmendment')}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function ConsultationEditorPage() {
  const params = useParams()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('clinic')
  const notify = useNotify()
  const lang = i18n.language
  const [confirm, setConfirm] = useState(false)
  const [followUp, setFollowUp] = useState(false)

  const existing = useGetConsultationQuery(params.id, { skip: !params.id })
  const consultation = existing.data
  const shareId = params.shareId ?? consultation?.shareId
  const overview = useGetOverviewQuery(shareId, { skip: !shareId, pollingInterval: 15000 })
  const { data: doctor } = useGetDoctorProfileQuery()
  const [create, createState] = useCreateConsultationMutation()
  const [update, updateState] = useUpdateConsultationMutation()
  const [finalise, finaliseState] = useFinaliseConsultationMutation()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    setValue,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(consultationSchema), defaultValues: blank })

  useEffect(() => {
    if (consultation) {
      const { visitDate, complaint, observations, assessment, plan, referencedDocumentIds } =
        consultation
      reset({ visitDate, complaint, observations, assessment, plan, referencedDocumentIds })
    }
  }, [consultation, reset])

  const locked = consultation && consultation.status !== 'draft'
  const outcome = accessOutcome(overview.error)
  const blocked = Boolean(outcome)
  const picked = useWatch({ control, name: 'referencedDocumentIds' })
  const busy = createState.isLoading || updateState.isLoading || finaliseState.isLoading
  const error = createState.error ?? updateState.error ?? finaliseState.error

  const persist = async (values) => {
    if (consultation) {
      return isDirty ? update({ id: consultation.id, ...values }).unwrap() : consultation
    }
    return create({ shareId, ...values }).unwrap()
  }

  const saveDraft = handleSubmit(async (values) => {
    try {
      const saved = await persist(values)
      notify(t('consultations.saved'))
      if (!consultation) navigate(`/doctor/consultations/${saved.id}`, { replace: true })
    } catch {
      /* shown below */
    }
  })

  const doFinalise = handleSubmit(async (values) => {
    if (!hasNotes(values)) {
      setConfirm(false)
      return setError('complaint', { message: 'validation.needNotes' })
    }
    try {
      const saved = await persist(values)
      await finalise(saved.id).unwrap()
      notify(t('consultations.finalised'))
      setConfirm(false)
      navigate(`/doctor/consultations/${saved.id}`, { replace: true })
    } catch {
      setConfirm(false)
    }
  })

  if (params.id && existing.isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  if (params.id && existing.isError) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <ErrorState onRetry={existing.refetch} />
      </div>
    )
  }

  const docs = overview.data?.documents ?? []
  const patientName = consultation?.patientName ?? overview.data?.share.patientName
  const toggleDoc = (id) =>
    setValue(
      'referencedDocumentIds',
      picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id],
      { shouldDirty: true },
    )

  return (
    <div>
      <Link
        to={shareId ? `/doctor/shares/${shareId}` : '/doctor/consultations'}
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('consultations.backToRecord')}
      </Link>

      <header className="mt-1 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-h1">
            {consultation ? t('consultations.noteTitle') : t('consultations.newTitle')}
          </h1>
          <p className="mt-1 text-body-lg text-muted">{patientName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {consultation && <ClinicStatusBadge status={consultation.status} />}
          {locked && (
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              {t('actions.print')}
            </Button>
          )}
        </div>
      </header>

      {blocked && (
        <p
          role="status"
          className="mt-4 rounded-md border border-warning-line bg-warning-bg p-3 text-small text-warning-fg print:hidden"
        >
          {t(`consultations.blocked.${outcome}`)}
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <form
            noValidate
            onSubmit={saveDraft}
            className="print-sheet space-y-5 rounded-xl border border-line bg-surface p-5 md:p-6"
            aria-label={t('consultations.noteTitle')}
          >
            <div className="hidden print:block">
              <PrintBrand title={t('consultations.noteTitle')} doctor={doctor} />
              <p className="mt-3 text-body">
                {t('consultations.printHeader', {
                  patient: patientName,
                  doctor: consultation?.doctorName,
                  date: formatDate(consultation?.visitDate, lang),
                })}
              </p>
            </div>

            {locked && (
              <p className="flex items-center gap-2 text-small text-muted print:hidden">
                <Lock className="size-4" aria-hidden="true" />
                {t('consultations.lockedNote', {
                  date: formatDateTime(consultation.finalisedAt, lang),
                })}
              </p>
            )}

            <Field
              id="visit-date"
              label={t('consultations.visitDate')}
              error={errors.visitDate && t(errors.visitDate.message)}
              className="max-w-56"
            >
              <Input
                id="visit-date"
                type="date"
                disabled={locked || blocked}
                invalid={Boolean(errors.visitDate)}
                {...register('visitDate')}
              />
            </Field>

            {NOTES.map((name) => (
              <Field
                key={name}
                id={`note-${name}`}
                label={t(`consultations.fields.${name}`)}
                error={errors[name] && t(errors[name].message)}
              >
                <Textarea
                  id={`note-${name}`}
                  rows={name === 'plan' ? 4 : 3}
                  disabled={locked || blocked}
                  invalid={Boolean(errors[name])}
                  {...register(name)}
                />
              </Field>
            ))}

            <fieldset disabled={locked || blocked}>
              <legend className="text-small font-semibold text-ink">
                {t('consultations.referenced')}
              </legend>
              <p className="text-caption text-muted">{t('consultations.referencedHint')}</p>
              {docs.length === 0 ? (
                <p className="mt-2 text-small text-muted">{t('overview.none')}</p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {docs.map((d) => (
                    <li key={d.id}>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          className="mt-1 size-4 accent-teal-700"
                          checked={picked.includes(d.id)}
                          onChange={() => toggleDoc(d.id)}
                        />
                        <span className="text-body">
                          {d.title}
                          <span className="block text-small text-muted">
                            {d.facility} · {formatDate(d.date, lang)}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>

            <ApiErrorNotice error={error} />

            {!locked && (
              <div className="flex flex-wrap gap-2 print:hidden">
                <Button
                  type="submit"
                  variant="secondary"
                  loading={busy}
                  disabled={blocked || !shareId}
                >
                  <Save aria-hidden="true" />
                  {t('actions.saveDraft')}
                </Button>
                <Button
                  type="button"
                  disabled={blocked || !shareId || busy}
                  onClick={() => setConfirm(true)}
                >
                  {t('consultations.finalise')}
                </Button>
              </div>
            )}
          </form>

          {locked && consultation.amendments.length > 0 && (
            <Card className="hidden print:block">
              <CardContent>
                <h2 className="text-h4">{t('consultations.amendments')}</h2>
                <ol className="mt-2 space-y-2">
                  {consultation.amendments.map((a) => (
                    <li key={a.id}>
                      {a.text} — {t('consultations.because', { reason: a.reason })}
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}

          {locked && (
            <>
              <Amendments consultation={consultation} />
              <Card className="print:hidden">
                <CardContent>
                  <h2 className="text-h4">{t('consultations.next')}</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button asChild variant="secondary">
                      <Link
                        to={`/doctor/prescriptions/new?share=${shareId}&consultation=${consultation.id}`}
                      >
                        <Pill aria-hidden="true" />
                        {t('share.prescribe')}
                      </Link>
                    </Button>
                    <Button asChild variant="secondary">
                      <Link
                        to={`/doctor/lab-orders?new=${shareId}&consultation=${consultation.id}`}
                      >
                        <FlaskConical aria-hidden="true" />
                        {t('share.labOrder')}
                      </Link>
                    </Button>
                    <Button variant="secondary" onClick={() => setFollowUp(true)}>
                      <CalendarPlus aria-hidden="true" />
                      {t('share.followUp')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>

        <aside aria-label={t('consultations.history')} className="print:hidden">
          <HistoryPanel
            overview={overview.data}
            isLoading={overview.isLoading && Boolean(shareId)}
          />
        </aside>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('consultations.confirmTitle')}</DialogTitle>
            <DialogDescription>{t('consultations.confirmBody')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              {t('actions.cancel')}
            </Button>
            <Button onClick={doFinalise} loading={busy}>
              {t('consultations.finalise')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {shareId && (
        <FollowUpDialog
          open={followUp}
          onOpenChange={setFollowUp}
          shareId={shareId}
          consultationId={consultation?.id}
        />
      )}
    </div>
  )
}
