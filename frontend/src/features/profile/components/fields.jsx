import { Children, cloneElement, forwardRef, isValidElement } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldError, Label } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'

const control =
  'w-full rounded-md border bg-surface px-3.5 text-[15px] text-ink shadow-xs focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none md:text-sm'

/** Label, control and error with the ids wired up for assistive tech. */
export function Field({ id, label, hint, optional, required, error, className, children }) {
  const { t } = useTranslation('profile')
  return (
    <div className={className}>
      <Label htmlFor={id} required={required}>
        {label}
        {optional && <span className="ml-1.5 font-normal text-muted">({t('optional')})</span>}
      </Label>
      {required
        ? Children.map(children, (child) =>
            isValidElement(child) && child.props.id === id
              ? cloneElement(child, { required: true })
              : child,
          )
        : children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-caption text-muted">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  )
}

export const Select = forwardRef(function Select({ invalid, className, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        control,
        'h-11 md:h-10',
        invalid ? 'border-conflict-fg' : 'border-line-strong',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
})

export const Textarea = forwardRef(function Textarea({ invalid, className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        control,
        'py-2.5 leading-6 disabled:cursor-not-allowed disabled:bg-subtle',
        invalid ? 'border-conflict-fg' : 'border-line-strong',
        className,
      )}
      {...props}
    />
  )
})

export function FormSection({ id, title, intro, children }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-line bg-surface p-5 md:p-6">
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      {intro && <p className="mt-1 text-body text-muted">{intro}</p>}
      <div className="mt-5 grid gap-5 sm:grid-cols-2">{children}</div>
    </section>
  )
}
