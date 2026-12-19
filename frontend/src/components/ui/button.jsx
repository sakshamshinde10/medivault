import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

const buttonVariants = cva(
  [
    'relative inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap select-none',
    'transition-[background-color,border-color,color,box-shadow,transform] duration-150',
    'active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:size-4 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-teal-700 text-white shadow-xs hover:bg-teal-800',
        dark: 'bg-navy-900 text-white shadow-xs hover:bg-navy-800',
        secondary:
          'border border-line-strong bg-surface text-ink shadow-xs hover:border-faint hover:bg-subtle',
        ghost: 'text-body hover:bg-subtle hover:text-ink',
        danger:
          'border border-conflict-line bg-conflict-bg text-conflict-fg hover:border-conflict-fg/40',
        link: 'h-auto rounded-sm p-0 text-teal-700 underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-11 px-3 text-[13px] md:h-9',
        md: 'h-11 px-4 text-sm md:h-10',
        lg: 'h-12 px-6 text-[15px]',
        icon: 'size-11 md:size-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {children}
        </>
      )}
    </Comp>
  )
}
