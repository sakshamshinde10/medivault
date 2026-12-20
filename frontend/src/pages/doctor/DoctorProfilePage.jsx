import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PageHeader } from '@/components/clinic/PageHeader'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { VerificationBadge } from '@/features/doctor/components/VerificationBadge'
import {
  useGetDoctorProfileQuery,
  useUpdateDoctorProfileMutation,
} from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { Field } from '@/features/profile/components/fields'
import { doctorProfileSchema } from '@/lib/validation/clinic'

const FIELDS = ['specialty', 'qualifications', 'clinicName', 'clinicAddress', 'phone']

export default function DoctorProfilePage() {
  const { t } = useTranslation('clinic')
  const notify = useNotify()
  const { data, isLoading, isError, refetch } = useGetDoctorProfileQuery()
  const [save, { isLoading: saving, error }] = useUpdateDoctorProfileMutation()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(doctorProfileSchema) })
  useEffect(() => {
    if (data) reset(Object.fromEntries(FIELDS.map((f) => [f, data[f] ?? ''])))
  }, [data, reset])

  if (isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  if (isError) return <ErrorState onRetry={refetch} />

  const submit = handleSubmit(async (v) => {
    try {
      await save(v).unwrap()
      notify(t('profile.saved'))
    } catch {
      /* shown below */
    }
  })

  return (
    <div className="max-w-3xl">
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      <Card className="mt-6">
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-h3">{data.name}</p>
              <p className="text-small text-muted">{data.email}</p>
            </div>
            <VerificationBadge verification={data.verification} />
          </div>
          <dl className="mt-4 text-small">
            <dt className="font-semibold text-ink">{t('profile.registration')}</dt>
            <dd className="text-muted">{data.registrationNumber ?? t('profile.noRegistration')}</dd>
          </dl>
          <p className="mt-3 rounded-md border border-info-line bg-info-bg p-3 text-small text-info-fg">
            {t('profile.verificationNote')}
          </p>
        </CardContent>
      </Card>
      <form
        noValidate
        onSubmit={submit}
        className="mt-6 space-y-4 rounded-xl border border-line bg-surface p-5 md:p-6"
      >
        <h2 className="text-h3">{t('profile.details')}</h2>
        <p className="text-small text-muted">{t('profile.detailsNote')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <Field
              key={f}
              id={`dp-${f}`}
              label={t(`profile.fields.${f}`)}
              error={errors[f] && t(errors[f].message)}
              className={f === 'clinicAddress' ? 'sm:col-span-2' : undefined}
            >
              <Input id={`dp-${f}`} invalid={Boolean(errors[f])} {...register(f)} />
            </Field>
          ))}
        </div>
        <ApiErrorNotice error={error} />
        <Button type="submit" loading={saving} disabled={!isDirty}>
          <Save aria-hidden="true" />
          {t('actions.save')}
        </Button>
      </form>
    </div>
  )
}
