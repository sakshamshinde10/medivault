import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import { useFieldArray, useForm } from 'react-hook-form'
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
import { labOrderSchema } from '@/lib/validation/clinic'
import { useCreateLabOrderMutation } from './labOrdersApi'

const blank = { urgency: 'routine', clinicalNote: '', tests: [{ name: '', note: '' }] }

/** Drafts a lab order. Test names are typed by the doctor; MedPass never suggests tests. */
function LabOrderForm({ onOpenChange, shareId, consultationId }) {
  const { t } = useTranslation('clinic')
  const navigate = useNavigate()
  const notify = useNotify()
  const [target, setTarget] = useState(shareId ?? '')
  const [targetError, setTargetError] = useState(null)
  const [create, { isLoading, error }] = useCreateLabOrderMutation()
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(labOrderSchema), defaultValues: blank })
  const { fields, append, remove } = useFieldArray({ control, name: 'tests' })

  const submit = handleSubmit(async (values) => {
    if (!target) return setTargetError(t('validation.patient'))
    try {
      const order = await create({ shareId: target, consultationId, ...values }).unwrap()
      notify(t('labOrders.saved'))
      onOpenChange(false)
      navigate(`/doctor/lab-orders/${order.id}`)
    } catch {
      /* shown below */
    }
  })

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('labOrders.newTitle')}</DialogTitle>
        <DialogDescription>{t('labOrders.newIntro')}</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field id="lab-patient" required label={t('fields.patient')} error={targetError}>
          <ShareSelect
            id="lab-patient"
            value={target}
            onChange={setTarget}
            invalid={Boolean(targetError)}
          />
        </Field>
        <Field id="lab-urgency" label={t('labOrders.urgency')}>
          <Select id="lab-urgency" {...register('urgency')}>
            <option value="routine">{t('labOrders.routine')}</option>
            <option value="urgent">{t('labOrders.urgent')}</option>
          </Select>
        </Field>
        <div>
          <h3 className="text-small font-semibold text-ink">{t('labOrders.tests')}</h3>
          {errors.tests?.message && (
            <p role="alert" className="text-small text-conflict-fg">
              {t(errors.tests.message)}
            </p>
          )}
          <ul className="mt-2 space-y-3">
            {fields.map((f, i) => (
              <li key={f.id} className="flex items-start gap-2">
                <div className="grid flex-1 gap-2 sm:grid-cols-2">
                  <Field
                    id={`test-${i}-name`}
                    required
                    label={t('labOrders.testName', { n: i + 1 })}
                    error={errors.tests?.[i]?.name?.message && t(errors.tests[i].name.message)}
                  >
                    <Input id={`test-${i}-name`} {...register(`tests.${i}.name`)} />
                  </Field>
                  <Field id={`test-${i}-note`} label={t('labOrders.testNote')}>
                    <Input id={`test-${i}-note`} {...register(`tests.${i}.note`)} />
                  </Field>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-[1.625rem]"
                  onClick={() => remove(i)}
                  disabled={fields.length === 1}
                  aria-label={t('labOrders.removeN', { n: i + 1 })}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="secondary"
            className="mt-2"
            onClick={() => append({ name: '', note: '' })}
          >
            <Plus aria-hidden="true" />
            {t('labOrders.addTest')}
          </Button>
        </div>
        <Field id="lab-note" label={t('labOrders.clinicalNote')}>
          <Textarea id="lab-note" rows={2} {...register('clinicalNote')} />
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
export function LabOrderDialog({ open, onOpenChange, ...props }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <LabOrderForm onOpenChange={onOpenChange} {...props} />
      </DialogContent>
    </Dialog>
  )
}
