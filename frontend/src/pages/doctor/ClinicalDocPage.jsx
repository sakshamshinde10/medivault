import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, FilePen, Printer, Save } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PrintBrand } from '@/components/clinic/PrintBrand'
import { ErrorState } from '@/components/feedback/ErrorState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useCancelClinicalDocMutation,
  useFinaliseClinicalDocMutation,
  useGetClinicalDocsQuery,
  useSignClinicalDocMutation,
  useUpdateClinicalDocMutation,
} from '@/features/clinicalDocs/clinicalDocsApi'
import { useGetDoctorProfileQuery } from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { Field, Textarea } from '@/features/profile/components/fields'
import { formatDate, formatDateTime } from '@/lib/date/format'
import { clinicalDocSchema } from '@/lib/validation/clinic'

export default function ClinicalDocPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation('clinic')
  const lang = i18n.language
  const notify = useNotify()
  const { data, isLoading, isError, refetch } = useGetClinicalDocsQuery()
  const { data: doctor } = useGetDoctorProfileQuery()
  const doc = data?.find((d) => d.id === id)
  const [update, s1] = useUpdateClinicalDocMutation()
  const [finalise, s2] = useFinaliseClinicalDocMutation()
  const [sign, s3] = useSignClinicalDocMutation()
  const [cancel, s4] = useCancelClinicalDocMutation()
  const error = s1.error ?? s2.error ?? s3.error ?? s4.error
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({ resolver: zodResolver(clinicalDocSchema) })

  useEffect(() => {
    if (doc) reset({ kind: doc.kind, title: doc.title, recipient: doc.recipient, body: doc.body })
  }, [doc, reset])

  if (isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  if (isError) return <ErrorState onRetry={refetch} />
  if (!doc) {
    return (
      <p className="rounded-xl border border-line bg-surface p-6 text-body">
        {t('errors.NOT_FOUND')}{' '}
        <Link className="font-semibold text-teal-700 hover:underline" to="/doctor/documents">
          {t('documents.back')}
        </Link>
      </p>
    )
  }
  const draft = doc.status === 'draft'
  const run = (fn, msg) => async () => {
    try {
      await fn(id).unwrap()
      notify(msg)
    } catch {
      /* shown below */
    }
  }
  const save = handleSubmit(async (v) => {
    try {
      await update({ id, ...v }).unwrap()
      notify(t('documents.saved'))
    } catch {
      /* shown below */
    }
  })

  return (
    <div>
      <Link
        to="/doctor/documents"
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('documents.back')}
      </Link>
      <header className="mt-1 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-h1">{doc.title}</h1>
          <p className="mt-1 text-body-lg text-muted">{doc.patientName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClinicStatusBadge status={doc.status} />
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t('actions.printPdf')}
          </Button>
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <article className="print-sheet relative rounded-xl border border-line bg-white p-5 md:p-8">
          <PrintBrand
            title={t(`documents.kinds.${doc.kind}`)}
            number={doc.number}
            doctor={doctor}
          />
          {doc.status !== 'signed' && (
            <p className="mt-3 font-semibold text-warning-fg">
              {t(`documents.mark.${doc.status}`, { defaultValue: '' })}
            </p>
          )}
          <p className="mt-4 text-small text-muted">
            {t('prescriptions.date', { date: formatDate(doc.signedAt ?? doc.createdAt, lang) })} ·{' '}
            {doc.patientName}
          </p>
          {doc.recipient && (
            <p className="mt-2 text-body">{t('documents.to', { name: doc.recipient })}</p>
          )}
          <h2 className="mt-4 text-h3">{doc.title}</h2>
          <p className="mt-2 text-body whitespace-pre-wrap">{doc.body}</p>
          <div className="mt-10 w-60">
            {doc.signedAt ? (
              <div className="border-b border-ink pb-2">
                <p className="font-display text-lg text-navy-900 italic">{doc.doctorName}</p>
                <p className="text-caption text-muted">
                  {t('prescriptions.signedOn', { date: formatDateTime(doc.signedAt, lang) })}
                </p>
                <p className="text-caption text-muted">{t('prescriptions.demoSignature')}</p>
              </div>
            ) : (
              <div className="h-14 border-b border-dashed border-ink" />
            )}
            <p className="mt-1 text-caption text-muted">
              {doc.signedAt
                ? t('prescriptions.signatureOf', { name: doc.doctorName })
                : t('prescriptions.signatureArea')}
            </p>
          </div>
        </article>

        <aside className="space-y-4 print:hidden">
          {draft && (
            <form
              noValidate
              onSubmit={save}
              className="space-y-3 rounded-xl border border-line bg-surface p-4"
            >
              <h2 className="text-h4">{t('documents.edit')}</h2>
              <Field
                id="cdp-title"
                required
                label={t('documents.titleField')}
                error={errors.title && t(errors.title.message)}
              >
                <Input id="cdp-title" invalid={Boolean(errors.title)} {...register('title')} />
              </Field>
              <Field id="cdp-recipient" label={t('documents.recipient')}>
                <Input id="cdp-recipient" {...register('recipient')} />
              </Field>
              <Field
                id="cdp-body"
                required
                label={t('documents.body')}
                error={errors.body && t(errors.body.message)}
              >
                <Textarea
                  id="cdp-body"
                  rows={6}
                  invalid={Boolean(errors.body)}
                  {...register('body')}
                />
              </Field>
              <Button type="submit" variant="secondary" className="w-full" loading={s1.isLoading}>
                <Save aria-hidden="true" />
                {t('actions.saveDraft')}
              </Button>
            </form>
          )}
          <ApiErrorNotice error={error} />
          {draft && (
            <Button
              className="w-full"
              loading={s2.isLoading}
              onClick={run(finalise, t('documents.finalisedToast'))}
            >
              {t('documents.finalise')}
            </Button>
          )}
          {doc.status === 'finalised' && (
            <Button
              className="w-full"
              loading={s3.isLoading}
              onClick={run(sign, t('documents.signedToast'))}
            >
              <FilePen aria-hidden="true" />
              {t('documents.sign')}
            </Button>
          )}
          {doc.status !== 'cancelled' && (
            <Button
              variant="danger"
              className="w-full"
              loading={s4.isLoading}
              onClick={run(cancel, t('documents.cancelledToast'))}
            >
              {t('documents.cancel')}
            </Button>
          )}
        </aside>
      </div>
    </div>
  )
}
