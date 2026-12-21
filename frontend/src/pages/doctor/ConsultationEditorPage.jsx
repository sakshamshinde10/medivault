import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Info, Lock, Pill, Printer, Save } from 'lucide-react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PrintBrand } from '@/components/clinic/PrintBrand'
import { PatientIdentityHeader } from '@/components/medical/MedicalHighlights'
import { ErrorState } from '@/components/feedback/ErrorState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { ChronoSelect } from '@/components/ui/chrono-select'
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
import {
  useGetDoctorProfileQuery,
  useGetOverviewQuery,
  useLazyIdentifyPatientQuery,
} from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { Field, Textarea } from '@/features/profile/components/fields'
import { formatDate, formatDateTime } from '@/lib/date/format'
import { amendSchema, consultationSchema, hasNotes } from '@/lib/validation/clinic'

const today = () => new Date().toISOString().slice(0, 10)
const blank = {
  visitDate: today(),
  complaint: '',
  symptoms: '',
  symptomDuration: '',
  medicalHistory: '',
  knownAllergies: '',
  currentMedications: '',
  observations: '',
  examinationNotes: '',
  diagnosis: '',
  assessment: '',
  plan: '',
  followUpDate: '',
  additionalNotes: '',
  referencedDocumentIds: [],
}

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
            id="am-text" required
            label={t('consultations.correction')}
            error={errors.text && t(errors.text.message)}
          >
            <Textarea id="am-text" rows={3} invalid={Boolean(errors.text)} {...register('text')} />
          </Field>
          <Field
            id="am-reason" required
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
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation('clinic')
  const notify = useNotify()
  const lang = i18n.language
  const [confirm, setConfirm] = useState(false)

  const existing = useGetConsultationQuery(params.id, { skip: !params.id })
  const consultation = existing.data
  const shareId = params.shareId ?? consultation?.shareId ?? null
  const patientCode = search.get('patientCode') ?? consultation?.patientCode ?? null
  const [identify, identified] = useLazyIdentifyPatientQuery()

  useEffect(() => {
    if (!shareId && patientCode && !consultation) identify(patientCode)
  }, [shareId, patientCode, consultation, identify])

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

  const liveDiagnosis = useWatch({ control, name: 'diagnosis' })
  const liveVisitDate = useWatch({ control, name: 'visitDate' })
  const liveAllergies = useWatch({ control, name: 'knownAllergies' })
  const liveMeds = useWatch({ control, name: 'currentMedications' })

  useEffect(() => {
    if (consultation) {
      reset({
        visitDate: consultation.visitDate,
        complaint: consultation.complaint ?? '',
        symptoms: consultation.symptoms ?? '',
        symptomDuration: consultation.symptomDuration ?? '',
        medicalHistory: consultation.medicalHistory ?? '',
        knownAllergies: consultation.knownAllergies ?? '',
        currentMedications: consultation.currentMedications ?? '',
        observations: consultation.observations ?? '',
        examinationNotes: consultation.examinationNotes ?? '',
        diagnosis: consultation.diagnosis ?? '',
        assessment: consultation.assessment ?? '',
        plan: consultation.plan ?? '',
        followUpDate: consultation.followUpDate ?? '',
        additionalNotes: consultation.additionalNotes ?? '',
        referencedDocumentIds: consultation.referencedDocumentIds ?? [],
      })
    }
  }, [consultation, reset])

  const locked = consultation && consultation.status !== 'draft'
  const outcome = shareId ? accessOutcome(overview.error) : null
  const blocked = Boolean(outcome)
  const canCreate = Boolean(shareId || patientCode || consultation)
  const picked = useWatch({ control, name: 'referencedDocumentIds' }) ?? []
  const busy = createState.isLoading || updateState.isLoading || finaliseState.isLoading
  const error = createState.error ?? updateState.error ?? finaliseState.error

  const persist = async (values) => {
    if (consultation) {
      return isDirty ? update({ id: consultation.id, ...values }).unwrap() : consultation
    }
    return create({
      ...(shareId ? { shareId } : { patientCode }),
      ...values,
    }).unwrap()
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
  const patientName =
    consultation?.patientName ?? overview.data?.share.patientName ?? identified.data?.name ?? 'Patient'
  const displayPatientCode =
    consultation?.patientCode ?? overview.data?.share.patientCode ?? patientCode
  const toggleDoc = (id) =>
    setValue(
      'referencedDocumentIds',
      picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id],
      { shouldDirty: true },
    )

  const rxLink = consultation
    ? shareId
      ? `/doctor/prescriptions/new?share=${shareId}&consultation=${consultation.id}`
      : `/doctor/prescriptions/new?consultation=${consultation.id}`
    : null

  return (
    <div>
      <Link
        to={shareId ? `/doctor/shares/${shareId}` : '/doctor/consultations'}
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {shareId ? t('consultations.backToRecord') : 'Back to Consultations'}
      </Link>

      <header className="mt-1 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-h1">
            {consultation ? t('consultations.noteTitle') : t('consultations.newTitle')}
          </h1>
          <p className="mt-1 text-body-lg text-muted">
            {patientName}
            {displayPatientCode && (
              <span className="ml-2 font-mono text-small text-muted">{displayPatientCode}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {consultation && <ClinicStatusBadge status={consultation.status} />}
          {rxLink && (
            <Button asChild variant="secondary">
              <Link to={rxLink}>
                <Pill aria-hidden="true" />
                Create Prescription & Lab Tests
              </Link>
            </Button>
          )}
          {locked && (
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              {t('actions.print')}
            </Button>
          )}
        </div>
      </header>

      <div className="mt-4 print:hidden">
        <PatientIdentityHeader
          name={patientName}
          patientCode={displayPatientCode}
          age={overview.data?.patient?.age}
          gender={overview.data?.patient?.gender}
          bloodGroup={overview.data?.patient?.bloodGroup}
          dateLabel="Consultation date"
          date={liveVisitDate || consultation?.visitDate}
          primaryDiagnosis={liveDiagnosis || consultation?.diagnosis}
          allergies={
            overview.data?.allergies?.length
              ? overview.data.allergies
              : liveAllergies?.trim()
                ? liveAllergies.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)
                : []
          }
          currentMedications={
            overview.data?.medications?.length
              ? overview.data.medications
              : liveMeds?.trim()
                ? liveMeds.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)
                : []
          }
        />
      </div>

      {blocked && (
        <p
          role="status"
          className="mt-4 rounded-md border border-warning-line bg-warning-bg p-3 text-small text-warning-fg print:hidden"
        >
          {t(`consultations.blocked.${outcome}`)}
        </p>
      )}

      {!shareId && (
        <p
          role="status"
          className="mt-4 flex items-start gap-2 rounded-md border border-info-line bg-info-bg p-3 text-small text-info-fg print:hidden"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          No previous medical records are available for this patient. You can start a new
          consultation.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <form
            noValidate
            onSubmit={saveDraft}
            className="print-sheet space-y-5 rounded-xl border border-line bg-surface p-5 shadow-card md:p-6"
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

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="visit-date" required
                label={t('consultations.visitDate')}
                error={errors.visitDate && t(errors.visitDate.message)}
              >
                <Controller
                  control={control}
                  name="visitDate"
                  render={({ field }) => (
                    <ChronoSelect
                      id="visit-date" required
                      value={field.value}
                      onChange={field.onChange}
                      disabled={locked || blocked}
                      clearable={false}
                      invalid={Boolean(errors.visitDate)}
                    />
                  )}
                />
              </Field>
              <Field id="follow-up-date" label="Follow-up Date (optional)">
                <Controller
                  control={control}
                  name="followUpDate"
                  render={({ field }) => (
                    <ChronoSelect
                      id="follow-up-date"
                      value={field.value}
                      onChange={field.onChange}
                      disabled={locked || blocked}
                      placeholder="Optional follow-up date"
                    />
                  )}
                />
              </Field>
            </div>

            <Field
              id="note-complaint"
              label="Chief Complaint"
              error={errors.complaint && t(errors.complaint.message)}
            >
              <Textarea id="note-complaint" rows={2} disabled={locked || blocked} {...register('complaint')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="note-symptoms" label="Symptoms">
                <Textarea id="note-symptoms" rows={2} disabled={locked || blocked} {...register('symptoms')} />
              </Field>
              <Field id="note-duration" label="Duration of Symptoms">
                <Input
                  id="note-duration"
                  placeholder="e.g. 3 days"
                  disabled={locked || blocked}
                  {...register('symptomDuration')}
                />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="note-allergies" label="Known Allergies">
                <Textarea id="note-allergies" rows={2} disabled={locked || blocked} {...register('knownAllergies')} />
              </Field>
              <Field id="note-current-meds" label="Current Medications">
                <Textarea id="note-current-meds" rows={2} disabled={locked || blocked} {...register('currentMedications')} />
              </Field>
            </div>

            <Field id="note-history" label="Relevant Medical History">
              <Textarea id="note-history" rows={2} disabled={locked || blocked} {...register('medicalHistory')} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="note-observations" label="Clinical Observations">
                <Textarea id="note-observations" rows={3} disabled={locked || blocked} {...register('observations')} />
              </Field>
              <Field id="note-exam" label="Examination Notes">
                <Textarea id="note-exam" rows={3} disabled={locked || blocked} {...register('examinationNotes')} />
              </Field>
            </div>

            <Field id="note-diagnosis" label="Diagnosis">
              <Input
                id="note-diagnosis"
                placeholder="Primary / working diagnosis"
                disabled={locked || blocked}
                {...register('diagnosis')}
              />
            </Field>

            <Field id="note-assessment" label="Doctor's Assessment">
              <Textarea id="note-assessment" rows={2} disabled={locked || blocked} {...register('assessment')} />
            </Field>

            <Field id="note-plan" label="Treatment Plan">
              <Textarea id="note-plan" rows={3} disabled={locked || blocked} {...register('plan')} />
            </Field>

            <Field id="note-extra" label="Additional Notes (optional)">
              <Textarea id="note-extra" rows={2} disabled={locked || blocked} {...register('additionalNotes')} />
            </Field>

            {shareId && (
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
            )}

            <ApiErrorNotice error={error} />

            {!locked && (
              <div className="flex flex-wrap gap-2 print:hidden">
                <Button
                  type="submit"
                  variant="secondary"
                  loading={busy}
                  disabled={blocked || !canCreate}
                >
                  <Save aria-hidden="true" />
                  {t('actions.saveDraft')}
                </Button>
                <Button
                  type="button"
                  disabled={blocked || !canCreate || busy}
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

          {locked && <Amendments consultation={consultation} />}
        </div>

        <aside aria-label={t('consultations.history')} className="print:hidden">
          {shareId ? (
            <HistoryPanel
              overview={overview.data}
              isLoading={overview.isLoading && Boolean(shareId)}
            />
          ) : (
            <Card>
              <CardContent>
                <h2 className="text-h4">Patient Records</h2>
                <p className="mt-2 text-small text-muted">
                  No previous medical records are available for this patient. You can start a new
                  consultation, create a prescription, and request laboratory tests directly.
                </p>
              </CardContent>
            </Card>
          )}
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
    </div>
  )
}
