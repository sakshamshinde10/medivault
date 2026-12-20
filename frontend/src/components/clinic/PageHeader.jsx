import { cn } from '@/lib/utils/cn'

/** Title row used by every workspace page: heading, one-line purpose, and the page's actions. */
export function PageHeader({ title, subtitle, actions, className }) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <h1 className="text-h1">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-body-lg text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
