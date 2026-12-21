import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { Button } from '@/components/ui/button'
import { ChronoSelect } from '@/components/ui/chrono-select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ShareSelect } from '@/features/doctor/components/ShareSelect'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { Field } from '@/features/profile/components/fields'
import { followUpSchema } from '@/lib/validation/clinic'
import { useCreateFollowUpMutation } from './followUpsApi'

const iso = (offsetDays) => new Date(Date.now() + offsetDays * 864e5).toISOString().slice(0, 10)

/** Creates a follow-up for one patient. Informational only: nothing is sent to the patient. */
function FollowUpForm({ onOpenChange, shareId, consultationId }) {
  const { t } = useTranslation('clinic')
  const notify = useNotify()
  const [create, { isLoading, error }] = useCreateFollowUpMutation()
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(followUpSchema),
    defaultValues: { dueDate: iso(14), reason: '' },
  })
  const picked = shareId !== undefined
  const [target, setTarget] = useState('')

  const submit = () =>
    handleSubmit(async (values) => {
      const id = shareId ?? target
      if (!id) return setError('reason', { message: 'validation.patient' })
      try {
        await create({ shareId: id, consultationId, ...values }).unwrap()
        notify(t('followUps.created'))
        onOpenChange(false)
      } catch {
        /* shown below */
      }
    })

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('followUps.newTitle')}</DialogTitle>
        <DialogDescription>{t('followUps.informational')}</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={submit()} className="space-y-4">
        {!picked && (
          <Field id="fu-patient" required label={t('fields.patient')}>
            <ShareSelect id="fu-patient" value={target} onChange={setTarget} />
          </Field>
        )}
        <Field
          id="fu-date"
          required
          label={t('followUps.due')}
          error={errors.dueDate && t(errors.dueDate.message)}
        >
          <Controller
            control={control}
            name="dueDate"
            render={({ field }) => (
              <ChronoSelect
                id="fu-date"
                required
                value={field.value}
                onChange={field.onChange}
                min={iso(0)}
                clearable={false}
                invalid={Boolean(errors.dueDate)}
              />
            )}
          />
        </Field>
        <Field
          id="fu-reason"
          required
          label={t('followUps.reason')}
          error={errors.reason && t(errors.reason.message)}
        >
          <Input id="fu-reason" invalid={Boolean(errors.reason)} {...register('reason')} />
        </Field>
        <ApiErrorNotice error={error} />
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" loading={isLoading}>
            {t('followUps.create')}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

/** The form mounts only while the dialog is open, so every opening starts from a clean state. */
export function FollowUpDialog({ open, onOpenChange, ...props }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <FollowUpForm onOpenChange={onOpenChange} {...props} />
      </DialogContent>
    </Dialog>
  )
}
