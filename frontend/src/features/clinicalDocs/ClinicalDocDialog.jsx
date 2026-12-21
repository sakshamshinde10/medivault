import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { Button } from '@/components/ui/button'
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
import { Field, Select, Textarea } from '@/features/profile/components/fields'
import { clinicalDocSchema } from '@/lib/validation/clinic'
import { useCreateClinicalDocMutation } from './clinicalDocsApi'

const blank = { kind: 'certificate', title: '', recipient: '', body: '' }

/** Writes a certificate, referral letter or patient-instruction sheet. Text is the doctor's own. */
function ClinicalDocForm({ onOpenChange }) {
  const { t } = useTranslation('clinic')
  const navigate = useNavigate()
  const notify = useNotify()
  const [target, setTarget] = useState('')
  const [targetError, setTargetError] = useState(null)
  const [create, { isLoading, error }] = useCreateClinicalDocMutation()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(clinicalDocSchema), defaultValues: blank })

  const submit = handleSubmit(async (values) => {
    if (!target) return setTargetError(t('validation.patient'))
    try {
      const doc = await create({ shareId: target, ...values }).unwrap()
      notify(t('documents.saved'))
      onOpenChange(false)
      navigate(`/doctor/documents/${doc.id}`)
    } catch {
      /* shown below */
    }
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('documents.newTitle')}</DialogTitle>
        <DialogDescription>{t('documents.newIntro')}</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field id="cd-patient" required label={t('fields.patient')} error={targetError}>
          <ShareSelect
            id="cd-patient"
            value={target}
            onChange={setTarget}
            invalid={Boolean(targetError)}
          />
        </Field>
        <Field id="cd-kind" required label={t('documents.kind')}>
          <Select id="cd-kind" {...register('kind')}>
            {['certificate', 'referral', 'instructions'].map((k) => (
              <option key={k} value={k}>
                {t(`documents.kinds.${k}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          id="cd-title"
          required
          label={t('documents.titleField')}
          error={errors.title && t(errors.title.message)}
        >
          <Input id="cd-title" invalid={Boolean(errors.title)} {...register('title')} />
        </Field>
        <Field id="cd-recipient" label={t('documents.recipient')}>
          <Input id="cd-recipient" {...register('recipient')} />
        </Field>
        <Field
          id="cd-body"
          required
          label={t('documents.body')}
          error={errors.body && t(errors.body.message)}
        >
          <Textarea id="cd-body" rows={6} invalid={Boolean(errors.body)} {...register('body')} />
        </Field>
        <ApiErrorNotice error={error} />
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" loading={isLoading}>
            {t('actions.saveDraft')}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

/** The form mounts only while the dialog is open, so every opening starts from a clean state. */
export function ClinicalDocDialog({ open, onOpenChange, ...props }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <ClinicalDocForm onOpenChange={onOpenChange} {...props} />
      </DialogContent>
    </Dialog>
  )
}
