import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, Pencil, Undo2, X, XCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { fieldEditSchema } from '@/lib/validation/documents'
import { cn } from '@/lib/utils/cn'

function confidenceLevel(confidence) {
  if (confidence >= 0.85) return 'high'
  if (confidence >= 0.7) return 'medium'
  return 'low'
}

function StateBadge({ state }) {
  const { t } = useTranslation('documents')
  if (state === 'extracted' || state === 'confirmed') return <StatusBadge status={state} />
  if (state === 'edited') {
    return (
      <Badge tone="info">
        <Pencil aria-hidden="true" />
        {t('state.edited')}
      </Badge>
    )
  }
  return (
    <Badge tone="neutral">
      <XCircle aria-hidden="true" />
      {t('state.rejected')}
    </Badge>
  )
}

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

  const errorId = `${field.id}-error`
  return (
    <form
      noValidate
      onSubmit={handleSubmit(({ value }) => onSave(value))}
      className="mt-3 flex flex-wrap items-start gap-2"
    >
      <div className="min-w-48 flex-1">
        <Label htmlFor={`${field.id}-input`} className="sr-only">
          {t('review.editLabel', { field: label })}
        </Label>
        <Input
          id={`${field.id}-input`}
          invalid={Boolean(errors.value)}
          aria-describedby={errors.value ? errorId : undefined}
          {...register('value')}
        />
        <FieldError id={errorId}>{errors.value && t(errors.value.message)}</FieldError>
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

/** One extracted value: read it, compare with the original, then confirm, edit or reject. */
export function FieldRow({ field, active, onActivate, onAction }) {
  const { t } = useTranslation('documents')
  const [editing, setEditing] = useState(false)
  const label = t(`fields.${field.key}`)
  const level = confidenceLevel(field.confidence)
  const resolved = field.state !== 'extracted'
  const missing = field.value === null
  const showConfidence = !resolved && !missing

  return (
    <li
      onMouseEnter={() => onActivate(field.line)}
      onFocusCapture={() => onActivate(field.line)}
      className={cn(
        'px-5 py-5 transition-colors md:px-6',
        active && 'bg-teal-50/60',
        field.state === 'rejected' && 'opacity-80',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-body font-semibold text-ink">{label}</h3>
          <p className="text-small text-muted">{t(`fieldHelp.${field.key}`)}</p>
        </div>
        <StateBadge state={field.state} />
      </div>

      {editing ? (
        <EditForm
          field={field}
          label={label}
          onCancel={() => setEditing(false)}
          onSave={(value) => {
            onAction({ fieldId: field.id, action: 'edit', value })
            setEditing(false)
          }}
        />
      ) : (
        <div className="mt-3">
          {missing ? (
            <p className="text-body text-muted italic">
              {t('review.notAvailable')}
              <span className="ml-2 text-small not-italic">{t('review.notAvailableNote')}</span>
            </p>
          ) : (
            <p
              className={cn(
                'text-figure text-h3 font-semibold text-ink',
                field.state === 'rejected' && 'line-through',
              )}
            >
              {field.value}
              {field.unit && (
                <span className="ml-1.5 text-small font-normal text-muted">{field.unit}</span>
              )}
            </p>
          )}

          {field.state === 'edited' && field.original !== field.value && (
            <p className="mt-1 text-small text-muted">
              {t('review.originallyRead', { value: field.original ?? t('review.notAvailable') })}
            </p>
          )}
          {field.reference && (
            <p className="mt-1 text-figure text-small text-muted">
              {t('review.reference', { range: field.reference })}
            </p>
          )}
          {showConfidence && (
            <p
              className={cn(
                'mt-2 text-small font-semibold',
                level === 'low' ? 'text-warning-fg' : 'text-muted',
              )}
            >
              {level === 'low' && '⚠ '}
              {t(`confidence.${level}`)}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {!resolved && (
              <>
                {!missing && (
                  <Button
                    size="sm"
                    aria-label={t('review.confirmField', { field: label })}
                    onClick={() => onAction({ fieldId: field.id, action: 'confirm' })}
                  >
                    <Check aria-hidden="true" />
                    {t('review.confirm')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  aria-label={t('review.editField', { field: label })}
                  onClick={() => setEditing(true)}
                >
                  <Pencil aria-hidden="true" />
                  {missing ? t('review.addValue') : t('review.edit')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('review.rejectField', { field: label })}
                  onClick={() => onAction({ fieldId: field.id, action: 'reject' })}
                >
                  <X aria-hidden="true" />
                  {t('review.reject')}
                </Button>
              </>
            )}
            {resolved && (
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('review.undoField', { field: label })}
                onClick={() => onAction({ fieldId: field.id, action: 'reset' })}
              >
                <Undo2 aria-hidden="true" />
                {t('review.undo')}
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}
