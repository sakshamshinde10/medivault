import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Pencil, Search, Undo2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'
import { fieldEditSchema } from '@/lib/validation/documents'
import { isUncertain } from '../reviewGroups'

function EditForm({ field, label, onSave, onCancel }) {
  const { t } = useTranslation('documents')
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(fieldEditSchema),
    defaultValues: { value: field.value ?? '' },
  })
  useEffect(() => setFocus('value'), [setFocus])

  return (
    <form
      noValidate
      onSubmit={handleSubmit(({ value }) => onSave(value))}
      className="mt-2 flex flex-wrap items-start gap-2"
    >
      <div className="min-w-44 flex-1">
        <Label htmlFor={`${field.id}-input`} required>
          {t('review.editLabel', { field: label })}
        </Label>
        <Input
          id={`${field.id}-input`}
          required
          invalid={Boolean(errors.value)}
          aria-describedby={errors.value ? `${field.id}-error` : undefined}
          {...register('value')}
        />
        <FieldError id={`${field.id}-error`}>{errors.value && t(errors.value.message)}</FieldError>
      </div>
      <Button type="submit">
        <Check aria-hidden="true" />
        {t('review.save')}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {t('review.cancel')}
      </Button>
    </form>
  )
}

/** One extracted value in plain words. Edit and "show in document" appear in detail mode. */
export function ReviewField({ field, detail, active, onShow, onSave, onRestore }) {
  const { t } = useTranslation('documents')
  const [editing, setEditing] = useState(false)
  const label = t(`fields.${field.key}`, { defaultValue: field.key })
  const missing = field.value === null || field.value === ''
  const verified = field.state === 'confirmed' || field.state === 'edited'
  const uncertain = isUncertain(field)

  return (
    <li className={cn('px-5 py-4 transition-colors md:px-6', active && 'bg-teal-50/60')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-small font-semibold text-muted">{label}</h3>
        {!missing && (
          <span
            className={cn('text-xs font-semibold', verified ? 'text-success-fg' : 'text-muted')}
          >
            {verified ? t('review.confirmedByYou') : t('review.aiExtracted')}
          </span>
        )}
      </div>

      {editing ? (
        <EditForm
          field={field}
          label={label}
          onCancel={() => setEditing(false)}
          onSave={(value) => {
            onSave(field.id, value)
            setEditing(false)
          }}
        />
      ) : (
        <>
          {missing ? (
            <p className="mt-0.5 text-body text-muted italic">{t('review.notAvailable')}</p>
          ) : (
            <p className="mt-0.5 text-figure text-lg font-semibold text-ink">
              {field.value}
              {field.unit && (
                <span className="ml-1.5 text-small font-normal text-muted">{field.unit}</span>
              )}
            </p>
          )}
          {field.reference && (
            <p className="text-small text-muted">
              {t('review.reference', { range: field.reference })}
            </p>
          )}
          {uncertain && (
            <p className="mt-1 text-small font-semibold text-warning-fg">{t('review.checkThis')}</p>
          )}
          {detail && field.state === 'edited' && field.original !== field.value && (
            <p className="mt-1 text-small text-muted">
              {t('review.originallyRead', { value: field.original ?? t('review.notAvailable') })}
            </p>
          )}
          {detail && (
            <div className="mt-2 flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="secondary"
                aria-label={t('review.editField', { field: label })}
                onClick={() => setEditing(true)}
              >
                <Pencil aria-hidden="true" />
                {missing ? t('review.addValue') : t('review.edit')}
              </Button>
              {field.line >= 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('review.showInDocument', { field: label })}
                  onClick={() => onShow(field.line)}
                >
                  <Search aria-hidden="true" />
                  {t('review.showInDocument', { field: '' }).trim()}
                </Button>
              )}
              {field.state === 'edited' && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('review.restoreField', { field: label })}
                  onClick={() => onRestore(field.id)}
                >
                  <Undo2 aria-hidden="true" />
                  {t('review.restore')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </li>
  )
}
