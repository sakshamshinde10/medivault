import { useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  FilePen,
  Plus,
  Printer,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { ErrorState } from '@/components/feedback/ErrorState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { Tabs } from '@/components/ui/tabs'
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
import { PatientPickerDialog } from '@/features/doctor/components/PatientPickerDialog'
import { accessOutcome } from '@/features/doctor/accessOutcome'
import { useGetDoctorProfileQuery, useGetOverviewQuery } from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { Field, Textarea } from '@/features/profile/components/fields'
import { MedicineReview, MedicineSuggestions } from '@/features/prescriptions/MedicineReview'
import { PrescriptionSheet } from '@/features/prescriptions/PrescriptionSheet'
import {
  useCancelPrescriptionMutation,
  useCreatePrescriptionMutation,
  useFinalisePrescriptionMutation,
  useGetPrescriptionQuery,
  useRevisePrescriptionMutation,
  useSignPrescriptionMutation,
  useUpdatePrescriptionMutation,
} from '@/features/prescriptions/prescriptionsApi'
import {
  blankMedicine,
  cancelSchema,
  prescriptionDraftSchema,
  prescriptionFinalSchema,
} from '@/lib/validation/clinic'

const MED_FIELDS = ['name', 'strength', 'form', 'dose', 'frequency', 'duration']

export default function PrescriptionEditorPage() {
  const { id } = useParams()
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const { t } = useTranslation('clinic')
  const notify = useNotify()
  const [view, setView] = useState('edit')
  const [dialog, setDialog] = useState(null) // 'sign' | 'cancel'
  const [cancelReason, setCancelReason] = useState('')
  const [cancelError, setCancelError] = useState(null)

  const existing = useGetPrescriptionQuery(id, { skip: !id })
  const rx = existing.data
  const shareId = id ? rx?.shareId : search.get('share')
  const consultationId = search.get('consultation') ?? rx?.consultationId ?? undefined
  const overview = useGetOverviewQuery(shareId, { skip: !shareId, pollingInterval: 15000 })
  const { data: doctor } = useGetDoctorProfileQuery()

  const [create, c1] = useCreatePrescriptionMutation()
  const [update, c2] = useUpdatePrescriptionMutation()
  const [finalise, c3] = useFinalisePrescriptionMutation()
  const [sign, c4] = useSignPrescriptionMutation()
  const [cancel, c5] = useCancelPrescriptionMutation()
  const [revise, c6] = useRevisePrescriptionMutation()
  const busy = [c1, c2, c3, c4, c5, c6].some((s) => s.isLoading)
  const error = [c1, c2, c3, c4, c6].map((s) => s.error).find(Boolean)

  const form = useForm({
    resolver: zodResolver(prescriptionDraftSchema),
    defaultValues: { diagnosis: '', advice: '', medicines: [blankMedicine()] },
  })
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = form
  const { fields, append, remove } = useFieldArray({ control, name: 'medicines' })

  useEffect(() => {
    if (rx) {
      reset({
        diagnosis: rx.diagnosis,
        advice: rx.advice,
        medicines: rx.medicines.length ? rx.medicines : [blankMedicine()],
      })
    }
  }, [rx, reset])

  const live = useWatch({ control }) ?? {}
  const editable = !rx || rx.status === 'draft'
  const blocked = accessOutcome(overview.error)
  const allergies = useMemo(() => overview.data?.allergies ?? [], [overview.data])
  const matches = useMemo(
    () =>
      allergies.filter((a) =>
        (live.medicines ?? []).some(
          (m) => m.name && m.name.toLowerCase().includes(a.name.toLowerCase()),
        ),
      ),
    [allergies, live.medicines],
  )

  const persist = async (values) => {
    if (!rx) return create({ shareId, consultationId, ...values }).unwrap()
    return isDirty ? update({ id: rx.id, ...values }).unwrap() : rx
  }

  const saveDraft = handleSubmit(async (values) => {
    try {
      const saved = await persist(values)
      notify(t('prescriptions.saved'))
      if (!rx) navigate(`/doctor/prescriptions/${saved.id}`, { replace: true })
    } catch {
      /* shown below */
    }
  })

  // Finalising needs every medicine fully specified; drafts stay lenient so work is never lost.
  const doFinalise = handleSubmit(async (values) => {
    const check = prescriptionFinalSchema.safeParse(values)
    if (!check.success) {
      check.error.issues.forEach((i) => setError(i.path.join('.'), { message: i.message }))
      return
    }
    try {
      const saved = await persist(values)
      await finalise(saved.id).unwrap()
      notify(t('prescriptions.finalisedToast'))
      navigate(`/doctor/prescriptions/${saved.id}`, { replace: true })
    } catch {
      /* shown below */
    }
  })

  const doSign = async () => {
    try {
      await sign(rx.id).unwrap()
      notify(t('prescriptions.signedToast'))
      setDialog(null)
    } catch {
      setDialog(null)
    }
  }

  const doCancel = async () => {
    const check = cancelSchema.safeParse({ reason: cancelReason })
    if (!check.success) return setCancelError(t(check.error.issues[0].message))
    try {
      await cancel({ id: rx.id, reason: check.data.reason }).unwrap()
      notify(t('prescriptions.cancelledToast'))
      setDialog(null)
      setCancelReason('')
    } catch {
      setDialog(null)
    }
  }

  const doRevise = async () => {
    try {
      const copy = await revise(rx.id).unwrap()
      notify(t('prescriptions.revisedToast'))
      navigate(`/doctor/prescriptions/${copy.id}`)
    } catch {
      /* shown below */
    }
  }

  // New prescription with no patient chosen yet.
  if (!id && !shareId) {
    return (
      <PatientPickerDialog
        open
        onOpenChange={(o) => !o && navigate('/doctor/prescriptions')}
        title={t('prescriptions.new')}
        onPick={(s) => navigate(`/doctor/prescriptions/new?share=${s}`, { replace: true })}
      />
    )
  }
  if (id && existing.isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  if (id && existing.isError) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <ErrorState onRetry={existing.refetch} />
      </div>
    )
  }

  const patientName = rx?.patientName ?? overview.data?.share.patientName
  const sheet = {
    ...(rx ?? {
      status: 'draft',
      number: t('prescriptions.numberPending'),
      doctorName: doctor?.name,
      patientName,
      createdAt: new Date().toISOString(),
    }),
    diagnosis: editable ? live.diagnosis : rx.diagnosis,
    advice: editable ? live.advice : rx.advice,
    medicines: editable ? (live.medicines ?? []) : rx.medicines,
    patientAge: rx?.patientAge ?? overview.data?.patient?.age,
    patientGender: rx?.patientGender ?? overview.data?.patient?.gender,
  }

  const tabs = [
    {
      id: 'edit',
      label: editable ? t('prescriptions.tabs.edit') : t('prescriptions.tabs.details'),
    },
    { id: 'preview', label: t('prescriptions.tabs.preview') },
  ]

  const medError = (i, name) =>
    errors.medicines?.[i]?.[name]?.message && t(errors.medicines[i][name].message)

  return (
    <div>
      <Link
        to={shareId ? `/doctor/shares/${shareId}` : '/doctor/prescriptions'}
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('consultations.backToRecord')}
      </Link>

      <header className="mt-1 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-h1">{rx ? rx.number : t('prescriptions.newTitle')}</h1>
          <p className="mt-1 text-body-lg text-muted">{patientName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClinicStatusBadge status={rx?.status ?? 'draft'} />
          <Button variant="secondary" onClick={() => window.print()} disabled={view !== 'preview'}>
            <Printer aria-hidden="true" />
            {t('actions.printPdf')}
          </Button>
        </div>
      </header>

      <p className="mt-3 flex items-start gap-2 rounded-md border border-info-line bg-info-bg p-3 text-small text-info-fg print:hidden">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('prescriptions.noAi')}
      </p>
      {blocked && (
        <p
          role="status"
          className="mt-3 rounded-md border border-warning-line bg-warning-bg p-3 text-small text-warning-fg print:hidden"
        >
          {t(`consultations.blocked.${blocked}`)}
        </p>
      )}
      {rx?.status === 'draft' && rx.supersedesId && (
        <p className="mt-3 text-small text-muted print:hidden">{t('prescriptions.revisionOf')}</p>
      )}
      {rx?.supersededById && (
        <p className="mt-3 text-small text-muted print:hidden">
          <Link
            className="font-semibold text-teal-700 hover:underline"
            to={`/doctor/prescriptions/${rx.supersededById}`}
          >
            {t('prescriptions.supersededBy')}
          </Link>
        </p>
      )}

      <Tabs
        tabs={tabs}
        value={view}
        onChange={setView}
        label={t('prescriptions.viewLabel')}
        className="mt-5 xl:hidden print:hidden"
      />

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <form
          noValidate
          onSubmit={saveDraft}
          aria-label={t('prescriptions.formLabel')}
          className={`space-y-5 print:hidden ${view === 'edit' ? '' : 'hidden xl:block'}`}
        >
          <fieldset disabled={!editable || blocked} className="space-y-5">
            {matches.length > 0 && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md border border-conflict-line bg-conflict-bg p-3 text-small font-semibold text-conflict-fg"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('prescriptions.allergyMatch', { names: matches.map((a) => a.name).join(', ') })}
              </p>
            )}
            {allergies.length > 0 && (
              <p className="text-small text-muted">
                {t('prescriptions.recordedAllergies', {
                  names: allergies.map((a) => a.name).join(', '),
                })}
              </p>
            )}

            <Field
              id="rx-diagnosis"
              label={t('prescriptions.diagnosis')}
              error={errors.diagnosis && t(errors.diagnosis.message)}
            >
              <Input
                id="rx-diagnosis"
                invalid={Boolean(errors.diagnosis)}
                {...register('diagnosis')}
              />
            </Field>

            <div>
              <h2 className="text-h4">{t('prescriptions.medicines')}</h2>
              {errors.medicines?.message && (
                <p role="alert" className="mt-1 text-small text-conflict-fg">
                  {t(errors.medicines.message)}
                </p>
              )}
              <ul className="mt-3 space-y-4">
                {fields.map((f, i) => (
                  <li key={f.id} className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-small font-semibold text-muted">
                        {t('prescriptions.medicineN', { n: i + 1 })}
                      </p>
                      {editable && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => remove(i)}
                          disabled={fields.length === 1}
                          aria-label={t('prescriptions.removeN', { n: i + 1 })}
                        >
                          <Trash2 aria-hidden="true" />
                          {t('actions.remove')}
                        </Button>
                      )}
                    </div>
                    <div className="mt-2 grid gap-3 sm:grid-cols-2">
                      {MED_FIELDS.map((name) => (
                        <Field
                          key={name}
                          id={`med-${i}-${name}`}
                          label={t(`prescriptions.fields.${name}`)}
                          error={medError(i, name)}
                          className={name === 'name' ? 'sm:col-span-2' : undefined}
                        >
                          <Input
                            id={`med-${i}-${name}`}
                            invalid={Boolean(medError(i, name))}
                            list={name === 'name' ? `med-suggest-${i}` : undefined}
                            autoComplete={name === 'name' ? 'off' : undefined}
                            {...register(`medicines.${i}.${name}`)}
                          />
                        </Field>
                      ))}
                      <Field
                        id={`med-${i}-instructions`}
                        label={t('prescriptions.fields.instructions')}
                        className="sm:col-span-2"
                        error={medError(i, 'instructions')}
                      >
                        <Input
                          id={`med-${i}-instructions`}
                          {...register(`medicines.${i}.instructions`)}
                        />
                      </Field>
                      {editable && (
                        <>
                          <MedicineSuggestions
                            id={`med-suggest-${i}`}
                            query={live.medicines?.[i]?.name}
                          />
                          <MedicineReview
                            shareId={shareId}
                            name={live.medicines?.[i]?.name}
                            diagnosis={live.diagnosis}
                            others={(live.medicines ?? [])
                              .filter((_, j) => j !== i)
                              .map((m) => m?.name)
                              .filter(Boolean)}
                          />
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {editable && (
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-3"
                  onClick={() => append(blankMedicine())}
                >
                  <Plus aria-hidden="true" />
                  {t('prescriptions.addMedicine')}
                </Button>
              )}
            </div>

            <Field
              id="rx-advice"
              label={t('prescriptions.advice')}
              error={errors.advice && t(errors.advice.message)}
            >
              <Textarea
                id="rx-advice"
                rows={3}
                invalid={Boolean(errors.advice)}
                {...register('advice')}
              />
            </Field>
          </fieldset>

          <ApiErrorNotice error={error} />

          <div className="flex flex-wrap gap-2">
            {editable && (
              <>
                <Button
                  type="submit"
                  variant="secondary"
                  loading={c1.isLoading || c2.isLoading}
                  disabled={blocked || busy}
                >
                  <Save aria-hidden="true" />
                  {t('actions.saveDraft')}
                </Button>
                <Button
                  type="button"
                  onClick={doFinalise}
                  loading={c3.isLoading}
                  disabled={blocked || busy}
                >
                  {t('prescriptions.finalise')}
                </Button>
              </>
            )}
            {rx?.status === 'finalised' && (
              <Button type="button" onClick={() => setDialog('sign')} disabled={blocked || busy}>
                <FilePen aria-hidden="true" />
                {t('prescriptions.sign')}
              </Button>
            )}
            {rx?.status === 'signed' && (
              <Button
                type="button"
                variant="secondary"
                onClick={doRevise}
                loading={c6.isLoading}
                disabled={blocked || busy}
              >
                {t('prescriptions.revise')}
              </Button>
            )}
            {rx && ['finalised', 'signed'].includes(rx.status) && (
              <Button
                type="button"
                variant="danger"
                onClick={() => setDialog('cancel')}
                disabled={busy}
              >
                <Ban aria-hidden="true" />
                {t('prescriptions.cancel')}
              </Button>
            )}
          </div>
          {rx?.status === 'signed' && (
            <p className="text-caption text-muted">{t('prescriptions.reviseNote')}</p>
          )}
        </form>

        <div className={view === 'preview' ? '' : 'hidden xl:block'}>
          <PrescriptionSheet rx={sheet} doctor={doctor} />
        </div>
      </div>

      <Dialog open={dialog === 'sign'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('prescriptions.signTitle')}</DialogTitle>
            <DialogDescription>
              {t('prescriptions.signBody', { name: doctor?.name })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              {t('actions.cancel')}
            </Button>
            <Button onClick={doSign} loading={c4.isLoading}>
              {t('prescriptions.sign')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'cancel'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('prescriptions.cancelTitle')}</DialogTitle>
            <DialogDescription>{t('prescriptions.cancelBody')}</DialogDescription>
          </DialogHeader>
          <Field id="cancel-reason" label={t('prescriptions.cancelReason')} error={cancelError}>
            <Input
              id="cancel-reason"
              value={cancelReason}
              invalid={Boolean(cancelError)}
              onChange={(e) => {
                setCancelReason(e.target.value)
                setCancelError(null)
              }}
            />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDialog(null)}>
              {t('actions.keep')}
            </Button>
            <Button variant="danger" onClick={doCancel} loading={c5.isLoading}>
              {t('prescriptions.cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
