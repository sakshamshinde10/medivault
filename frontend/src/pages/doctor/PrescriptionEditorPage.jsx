import { useEffect, useMemo, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  FilePen,
  FlaskConical,
  Plus,
  Printer,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PatientIdentityHeader } from '@/components/medical/MedicalHighlights'
import { ErrorState } from '@/components/feedback/ErrorState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { ChronoSelect } from '@/components/ui/chrono-select'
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
import { PatientLookupCard } from '@/features/doctor/components/PatientLookupCard'
import { accessOutcome } from '@/features/doctor/accessOutcome'
import {
  useGetDoctorProfileQuery,
  useGetOverviewQuery,
  useLazyIdentifyPatientQuery,
  useSuggestLabTestsMutation,
} from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { useGetConsultationQuery } from '@/features/consultations/consultationsApi'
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
  MEDICINE_FORMS,
  MEDICINE_ROUTES,
  blankLabTest,
  blankMedicine,
  cancelSchema,
  prescriptionDraftSchema,
  prescriptionFinalSchema,
} from '@/lib/validation/clinic'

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
  const consultationId = search.get('consultation') ?? rx?.consultationId ?? undefined
  const consultationQuery = useGetConsultationQuery(consultationId, { skip: !consultationId })
  const consultation = consultationQuery.data
  const shareId = id ? rx?.shareId : (search.get('share') ?? consultation?.shareId ?? null)
  const patientCode = search.get('patientCode') ?? rx?.patientCode ?? consultation?.patientCode ?? null
  const [identify, identified] = useLazyIdentifyPatientQuery()

  useEffect(() => {
    if (!shareId && patientCode && !rx && !consultation) identify(patientCode)
  }, [shareId, patientCode, rx, consultation, identify])

  const overview = useGetOverviewQuery(shareId, { skip: !shareId, pollingInterval: 15000 })
  const { data: doctor } = useGetDoctorProfileQuery()

  const [create, c1] = useCreatePrescriptionMutation()
  const [update, c2] = useUpdatePrescriptionMutation()
  const [finalise, c3] = useFinalisePrescriptionMutation()
  const [sign, c4] = useSignPrescriptionMutation()
  const [cancel, c5] = useCancelPrescriptionMutation()
  const [revise, c6] = useRevisePrescriptionMutation()
  const [suggestLabs, labSuggestState] = useSuggestLabTestsMutation()

  const busy = [c1, c2, c3, c4, c5, c6].some((s) => s.isLoading)
  const error = [c1, c2, c3, c4, c6].map((s) => s.error).find(Boolean)

  const form = useForm({
    resolver: zodResolver(prescriptionDraftSchema),
    defaultValues: {
      diagnosis: '',
      advice: '',
      followUpDate: '',
      medicines: [],
      laboratoryTests: [],
    },
  })
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = form
  const medArray = useFieldArray({ control, name: 'medicines' })
  const labArray = useFieldArray({ control, name: 'laboratoryTests' })

  useEffect(() => {
    if (rx) {
      reset({
        diagnosis: rx.diagnosis ?? '',
        advice: rx.advice ?? '',
        followUpDate: rx.followUpDate ?? '',
        medicines: rx.medicines ?? [],
        laboratoryTests: rx.laboratoryTests ?? [],
      })
    } else if (consultation && !isDirty) {
      reset({
        diagnosis: consultation.diagnosis ?? '',
        advice: '',
        followUpDate: consultation.followUpDate ?? '',
        medicines: [],
        laboratoryTests: [],
      })
    }
  }, [rx, consultation, reset, isDirty])

  const live = useWatch({ control }) ?? {}
  const editable = !rx || rx.status === 'draft'
  const blocked = shareId ? accessOutcome(overview.error) : null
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
    if (!rx) {
      return create({
        ...(shareId ? { shareId } : {}),
        ...(patientCode ? { patientCode } : {}),
        ...(consultationId ? { consultationId } : {}),
        ...values,
      }).unwrap()
    }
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

  const handleSuggestLabs = () => {
    suggestLabs({
      diagnosis: live.diagnosis || consultation?.diagnosis,
      complaint: consultation?.complaint,
      symptoms: consultation?.symptoms,
      assessment: consultation?.assessment,
      patientAge: rx?.patientAge ?? overview.data?.patient?.age ?? null,
      patientGender: rx?.patientGender ?? overview.data?.patient?.gender ?? null,
    })
  }

  if (!id && !shareId && !consultationId && !patientCode) {
    return (
      <Dialog open onOpenChange={(o) => !o && navigate('/doctor/prescriptions')}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('prescriptions.new')}</DialogTitle>
          </DialogHeader>
          <PatientLookupCard compact />
        </DialogContent>
      </Dialog>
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

  const patientName =
    rx?.patientName ??
    overview.data?.share.patientName ??
    consultation?.patientName ??
    identified.data?.name ??
    'Patient'
  const sheet = {
    ...(rx ?? {
      status: 'draft',
      number: t('prescriptions.numberPending'),
      doctorName: doctor?.name,
      patientName,
      patientCode,
      createdAt: new Date().toISOString(),
    }),
    diagnosis: editable ? live.diagnosis : rx.diagnosis,
    advice: editable ? live.advice : rx.advice,
    followUpDate: editable ? live.followUpDate : rx.followUpDate,
    medicines: editable ? (live.medicines ?? []) : (rx.medicines ?? []),
    laboratoryTests: editable ? (live.laboratoryTests ?? []) : (rx.laboratoryTests ?? []),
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
        to={
          consultationId
            ? `/doctor/consultations/${consultationId}`
            : shareId
              ? `/doctor/shares/${shareId}`
              : '/doctor/prescriptions'
        }
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {consultationId ? 'Back to Consultation' : t('consultations.backToRecord')}
      </Link>

      <header className="mt-1 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-h1">{rx ? rx.number : t('prescriptions.newTitle')}</h1>
          <p className="mt-1 text-body-lg text-muted">
            {patientName}
            {patientCode && <span className="ml-2 font-mono text-small">{patientCode}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClinicStatusBadge status={rx?.status ?? 'draft'} />
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t('actions.printPdf')}
          </Button>
        </div>
      </header>

      <div className="mt-4 print:hidden">
        <PatientIdentityHeader
          name={patientName}
          patientCode={patientCode}
          age={rx?.patientAge ?? overview.data?.patient?.age}
          gender={rx?.patientGender ?? overview.data?.patient?.gender}
          bloodGroup={overview.data?.patient?.bloodGroup}
          dateLabel={rx?.signedAt ? 'Issued on' : 'Prescription date'}
          date={rx?.signedAt ?? rx?.createdAt ?? new Date().toISOString()}
          primaryDiagnosis={editable ? live.diagnosis : rx?.diagnosis}
          allergies={allergies}
          currentMedications={overview.data?.medications ?? []}
        />
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-md border border-info-line bg-info-bg p-3 text-small text-info-fg print:hidden">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        You can prescribe medicines only, laboratory tests only, or both. Every item requires your
        explicit approval.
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
          className={`space-y-6 print:hidden ${view === 'edit' ? '' : 'hidden xl:block'}`}
        >
          <fieldset disabled={!editable || blocked} className="space-y-6">
            {matches.length > 0 && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md border border-conflict-line bg-conflict-bg p-3 text-small font-semibold text-conflict-fg"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('prescriptions.allergyMatch', { names: matches.map((a) => a.name).join(', ') })}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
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
              <Field id="rx-follow-up" label="Follow-up Date">
                <Controller
                  control={control}
                  name="followUpDate"
                  render={({ field }) => (
                    <ChronoSelect
                      id="rx-follow-up"
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Optional follow-up date"
                    />
                  )}
                />
              </Field>
            </div>

            {/* Medicines Section */}
            <section>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-h4">{t('prescriptions.medicines')}</h2>
                {editable && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => medArray.append(blankMedicine())}
                  >
                    <Plus aria-hidden="true" />
                    {t('prescriptions.addMedicine')}
                  </Button>
                )}
              </div>
              {errors.medicines?.message && (
                <p role="alert" className="mt-1 text-small text-conflict-fg">
                  {t(errors.medicines.message)}
                </p>
              )}
              {medArray.fields.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-line-strong p-4 text-small text-muted">
                  No medicines added. Leave empty if this prescription is for laboratory tests only.
                </p>
              ) : (
                <ul className="mt-3 space-y-4">
                  {medArray.fields.map((f, i) => (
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
                            onClick={() => medArray.remove(i)}
                            aria-label={t('prescriptions.removeN', { n: i + 1 })}
                          >
                            <Trash2 aria-hidden="true" />
                            {t('actions.remove')}
                          </Button>
                        )}
                      </div>
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <Field
                          id={`med-${i}-name`}
                          label={t('prescriptions.fields.name')}
                          error={medError(i, 'name')}
                          className="sm:col-span-2"
                        >
                          <Input
                            id={`med-${i}-name`}
                            invalid={Boolean(medError(i, 'name'))}
                            list={`med-suggest-${i}`}
                            autoComplete="off"
                            {...register(`medicines.${i}.name`)}
                          />
                        </Field>
                        <Field id={`med-${i}-generic`} label="Generic Name">
                          <Input id={`med-${i}-generic`} {...register(`medicines.${i}.genericName`)} />
                        </Field>
                        <Field id={`med-${i}-brand`} label="Brand Name">
                          <Input id={`med-${i}-brand`} {...register(`medicines.${i}.brandName`)} />
                        </Field>
                        <Field id={`med-${i}-strength`} label={t('prescriptions.fields.strength')}>
                          <Input id={`med-${i}-strength`} placeholder="e.g. 500 mg" {...register(`medicines.${i}.strength`)} />
                        </Field>
                        <Field id={`med-${i}-form`} label={t('prescriptions.fields.form')}>
                          <Input id={`med-${i}-form`} list={`med-forms-${i}`} {...register(`medicines.${i}.form`)} />
                          <datalist id={`med-forms-${i}`}>
                            {MEDICINE_FORMS.map((opt) => (
                              <option key={opt} value={opt} />
                            ))}
                          </datalist>
                        </Field>
                        <Field
                          id={`med-${i}-dose`}
                          label={t('prescriptions.fields.dose')}
                          error={medError(i, 'dose')}
                        >
                          <Input
                            id={`med-${i}-dose`}
                            invalid={Boolean(medError(i, 'dose'))}
                            placeholder="e.g. 1 tablet"
                            {...register(`medicines.${i}.dose`)}
                          />
                        </Field>
                        <Field id={`med-${i}-route`} label="Route">
                          <Input id={`med-${i}-route`} list={`med-routes-${i}`} placeholder="e.g. Oral" {...register(`medicines.${i}.route`)} />
                          <datalist id={`med-routes-${i}`}>
                            {MEDICINE_ROUTES.map((opt) => (
                              <option key={opt} value={opt} />
                            ))}
                          </datalist>
                        </Field>
                        <Field
                          id={`med-${i}-frequency`}
                          label={t('prescriptions.fields.frequency')}
                          error={medError(i, 'frequency')}
                        >
                          <Input
                            id={`med-${i}-frequency`}
                            invalid={Boolean(medError(i, 'frequency'))}
                            placeholder="e.g. twice daily"
                            {...register(`medicines.${i}.frequency`)}
                          />
                        </Field>
                        <Field
                          id={`med-${i}-duration`}
                          label={t('prescriptions.fields.duration')}
                          error={medError(i, 'duration')}
                        >
                          <Input
                            id={`med-${i}-duration`}
                            invalid={Boolean(medError(i, 'duration'))}
                            placeholder="e.g. 5 days"
                            {...register(`medicines.${i}.duration`)}
                          />
                        </Field>
                        <Field id={`med-${i}-quantity`} label="Quantity (optional)">
                          <Input id={`med-${i}-quantity`} placeholder="e.g. 10 tablets" {...register(`medicines.${i}.quantity`)} />
                        </Field>
                        <Field
                          id={`med-${i}-instructions`}
                          label={t('prescriptions.fields.instructions')}
                          className="sm:col-span-2"
                        >
                          <Input
                            id={`med-${i}-instructions`}
                            placeholder="e.g. after food"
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
                              medicineDetails={live.medicines?.[i]}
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
              )}
            </section>

            {/* Integrated Laboratory Tests Section */}
            <section className="border-t border-line pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-h4">
                  <FlaskConical className="size-4 text-teal-700" aria-hidden="true" />
                  Laboratory Tests (optional)
                </h2>
                {editable && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={labSuggestState.isLoading}
                      onClick={handleSuggestLabs}
                    >
                      <Sparkles aria-hidden="true" />
                      AI Suggestions
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => labArray.append(blankLabTest())}
                    >
                      <Plus aria-hidden="true" />
                      Add Test
                    </Button>
                  </div>
                )}
              </div>

              {labSuggestState.data && (
                <div className="mt-3 rounded-lg border border-info-line bg-info-bg/60 p-3.5 text-small">
                  <p className="font-semibold text-ink">
                    AI-suggested investigations (approval required — nothing is added automatically)
                  </p>
                  {labSuggestState.data.note && (
                    <p className="mt-1 text-muted">{labSuggestState.data.note}</p>
                  )}
                  {labSuggestState.data.suggestions?.length > 0 && (
                    <ul className="mt-2 space-y-2">
                      {labSuggestState.data.suggestions.map((s) => (
                        <li
                          key={s.testName}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-white p-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-ink">
                              {s.testName}{' '}
                              {s.category && (
                                <span className="font-normal text-muted">· {s.category}</span>
                              )}
                            </p>
                            {s.reason && <p className="text-caption text-muted">{s.reason}</p>}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              labArray.append({
                                testName: s.testName,
                                category: s.category,
                                reason: s.reason,
                                clinicalIndication: s.clinicalIndication,
                                instructions: '',
                                fastingRequired: s.fastingRequired,
                                priority: s.priority,
                              })
                            }
                          >
                            <Plus aria-hidden="true" />
                            Add
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {labArray.fields.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-line-strong p-4 text-small text-muted">
                  No laboratory tests requested.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {labArray.fields.map((f, i) => (
                    <li key={f.id} className="rounded-lg border border-line bg-surface p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-small font-semibold text-muted">Test {i + 1}</p>
                        {editable && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => labArray.remove(i)}
                          >
                            <Trash2 aria-hidden="true" />
                            {t('actions.remove')}
                          </Button>
                        )}
                      </div>
                      <div className="mt-2 grid gap-3 sm:grid-cols-2">
                        <Field id={`lab-${i}-name`} label="Test Name" className="sm:col-span-2">
                          <Input
                            id={`lab-${i}-name`}
                            placeholder="e.g. Complete Blood Count (CBC)"
                            {...register(`laboratoryTests.${i}.testName`)}
                          />
                        </Field>
                        <Field id={`lab-${i}-category`} label="Category">
                          <Input
                            id={`lab-${i}-category`}
                            placeholder="e.g. Hematology"
                            {...register(`laboratoryTests.${i}.category`)}
                          />
                        </Field>
                        <Field id={`lab-${i}-priority`} label="Priority">
                          <select
                            id={`lab-${i}-priority`}
                            className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-sm md:h-10"
                            {...register(`laboratoryTests.${i}.priority`)}
                          >
                            <option value="routine">Routine</option>
                            <option value="urgent">Urgent</option>
                          </select>
                        </Field>
                        <Field id={`lab-${i}-reason`} label="Reason / Indication" className="sm:col-span-2">
                          <Input id={`lab-${i}-reason`} {...register(`laboratoryTests.${i}.reason`)} />
                        </Field>
                        <Field id={`lab-${i}-inst`} label="Special Instructions" className="sm:col-span-2">
                          <Input id={`lab-${i}-inst`} {...register(`laboratoryTests.${i}.instructions`)} />
                        </Field>
                        <label className="flex items-center gap-2 text-small text-ink sm:col-span-2">
                          <input
                            type="checkbox"
                            className="size-4 accent-teal-700"
                            {...register(`laboratoryTests.${i}.fastingRequired`)}
                          />
                          Fasting required
                        </label>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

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
