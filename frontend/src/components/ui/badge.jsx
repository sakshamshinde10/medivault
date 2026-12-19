import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils/cn'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs leading-5 font-semibold whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0',
  {
    variants: {
      tone: {
        neutral: 'border-line bg-subtle text-body',
        success: 'border-success-line bg-success-bg text-success-fg',
        warning: 'border-warning-line bg-warning-bg text-warning-fg',
        conflict: 'border-conflict-line bg-conflict-bg text-conflict-fg',
        info: 'border-info-line bg-info-bg text-info-fg',
        brand: 'border-teal-100 bg-teal-50 text-teal-700',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)

/** Status chip. Always pair tone with an icon or label; colour is never the only signal. */
export function Badge({ className, tone, children, ...props }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {children}
    </span>
  )
}
