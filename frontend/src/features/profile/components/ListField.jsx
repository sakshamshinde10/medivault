import { useController, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { describedBy } from '../describedBy'
import { Field, Textarea } from './fields'

const checkbox =
  'size-5 shrink-0 rounded-sm border-line-strong accent-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/20'

/**
 * A list the patient types one entry per line, or marks as "none".
 * Saying "none" is a real answer, so these fields can't be left silently blank.
 */
export function ListField({ name, control, register, error }) {
  const { t } = useTranslation('profile')
  const none = useWatch({ control, name: `${name}.none` })
  const { field } = useController({ control, name: `${name}.text` })
  const id = `pf-${name}`

  return (
    <Field
      id={id}
      required={!none}
      className="sm:col-span-2"
      label={t(`medical.${name}.label`)}
      hint={t(`medical.${name}.hint`)}
      error={error && t(error)}
    >
      <Textarea
        id={id}
        rows={3}
        disabled={none}
        invalid={Boolean(error)}
        aria-describedby={describedBy(id, { hint: true, error })}
        placeholder={t(`medical.${name}.placeholder`)}
        {...field}
      />
      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2.5 md:min-h-9">
        <input type="checkbox" className={checkbox} {...register(`${name}.none`)} />
        <span className="text-body text-small">{t(`medical.${name}.none`)}</span>
      </label>
    </Field>
  )
}
