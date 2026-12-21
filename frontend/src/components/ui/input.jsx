import { cn } from '@/lib/utils/cn'
import { useTranslation } from 'react-i18next'

export function Input({ className, type = 'text', invalid = false, ...props }) {
  return (
    <input
      type={type}
      aria-invalid={invalid || undefined}
      className={cn(
        'h-11 w-full rounded-md border bg-surface px-3.5 text-[15px] text-ink shadow-xs md:h-10 md:text-sm',
        'transition-[border-color,box-shadow] duration-150 placeholder:text-faint',
        'focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 focus-visible:outline-none',
        'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-muted',
        invalid ? 'border-conflict-fg' : 'border-line-strong hover:border-faint',
        className,
      )}
      {...props}
    />
  )
}

export function RequiredMark() {
  return (
    <span aria-hidden="true" data-required-mark className="ml-1 text-[#DC2626] after:content-['*']" />
  )
}

export function RequiredFieldsNote() {
  const { t } = useTranslation('common')
  return <p className="text-caption text-muted">{t('requiredFields')}</p>
}

export function Label({ className, children, required, ...props }) {
  return (
    <label className={cn('mb-1.5 block text-small font-semibold text-ink', className)} {...props}>
      {children}
      {required && <RequiredMark />}
    </label>
  )
}

export function FieldError({ className, children, ...props }) {
  if (!children) return null
  return (
    <p role="alert" className={cn('mt-1.5 text-small text-conflict-fg', className)} {...props}>
      {children}
    </p>
  )
}
