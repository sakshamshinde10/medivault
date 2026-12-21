import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FieldError, Label, RequiredMark } from '@/components/ui/input'
import { dismissConflictSchema, resolveConflictSchema } from '@/lib/validation/timeline'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const NEITHER = 'neither'

function ConflictForm({ conflict, mode, docTitles, busy, onSubmit, onCancel }) {
  const { t, i18n } = useTranslation('timeline')
  const resolving = mode === 'resolve'
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(resolving ? resolveConflictSchema : dismissConflictSchema),
    defaultValues: { choice: '', note: '' },
  })

  const options = [
    ...conflict.sides.map((side) => ({
      value: side.documentId,
      label: t('dialog.choiceSide', { value: side.value }),
      hint: `${docTitles[side.documentId] ?? ''} · ${formatDate(side.date, i18n.language)}`,
    })),
    { value: NEITHER, label: t('dialog.choiceNeither'), hint: t('dialog.choiceNeitherHint') },
  ]

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-5">
      {resolving && (
        <fieldset>
          <legend className="mb-2 text-small font-semibold text-ink">
            {t('dialog.choiceLegend')}
            <RequiredMark />
          </legend>
          <div className="space-y-2">
            {options.map((option) => (
              <label
                key={option.value}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface p-3 has-[:checked]:border-teal-600 has-[:checked]:bg-teal-50"
              >
                <input
                  type="radio"
                  required
                  value={option.value}
                  aria-invalid={Boolean(errors.choice) || undefined}
                  className="mt-1 size-4 accent-teal-700"
                  {...register('choice')}
                />
                <span>
                  <span className="block text-body font-semibold text-ink">{option.label}</span>
                  <span className="block text-small text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <FieldError>{errors.choice && t(errors.choice.message)}</FieldError>
        </fieldset>
      )}

      <div>
        <Label htmlFor="conflict-note" required={!resolving}>
          {resolving ? t('dialog.noteOptional') : t('dialog.noteRequired')}
        </Label>
        <textarea
          id="conflict-note"
          required={!resolving}
          rows={3}
          aria-invalid={Boolean(errors.note) || undefined}
          aria-describedby={errors.note ? 'conflict-note-error' : undefined}
          className={cn(
            'w-full rounded-md border bg-surface px-3.5 py-2.5 text-[15px] text-ink shadow-xs md:text-sm',
            'placeholder:text-faint focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none',
            errors.note ? 'border-conflict-fg' : 'border-line-strong',
          )}
          placeholder={t('dialog.notePlaceholder')}
          {...register('note')}
        />
        <FieldError id="conflict-note-error">{errors.note && t(errors.note.message)}</FieldError>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('dialog.cancel')}
        </Button>
        <Button type="submit" loading={busy}>
          {resolving ? t('dialog.resolveSubmit') : t('dialog.dismissSubmit')}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Resolve or dismiss a flag. MedPass never picks a side; the patient decides and says why. */
export function ConflictDialog({ conflict, mode, docTitles, busy, onSubmit, onClose }) {
  const { t } = useTranslation('timeline')
  return (
    <Dialog open={Boolean(mode)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === 'resolve' ? t('dialog.resolveTitle') : t('dialog.dismissTitle')}
          </DialogTitle>
          <DialogDescription>
            {mode === 'resolve'
              ? t('dialog.resolveBody', { subject: conflict.subject })
              : t('dialog.dismissBody', { subject: conflict.subject })}
          </DialogDescription>
        </DialogHeader>
        {mode && (
          <ConflictForm
            conflict={conflict}
            mode={mode}
            docTitles={docTitles}
            busy={busy}
            onSubmit={onSubmit}
            onCancel={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
