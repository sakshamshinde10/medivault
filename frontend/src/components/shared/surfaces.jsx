import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils/cn'

/*
 * MediVault's card vocabulary. Each kind of information has its own treatment:
 *   StatCard      a number with context          (overview)
 *   ActionCard    something to do, whole card is the link
 *   SectionCard   a titled group of records      (medicines, labs, ...)
 *   StatusPanel   a tinted notice with one next action (review, conflict)
 *   InfoTile      one labelled value             (profile details)
 * Tones map to the status palette: teal confirmed, amber review, blue info, red conflict, navy neutral.
 */

const tones = {
  teal: {
    tint: 'bg-tint-teal',
    icon: 'bg-teal-600/12 text-teal-700',
    accent: 'bg-teal-600',
    text: 'text-teal-700',
  },
  amber: {
    tint: 'bg-tint-amber',
    icon: 'bg-amber-500/15 text-warning-fg',
    accent: 'bg-amber-500',
    text: 'text-warning-fg',
  },
  blue: {
    tint: 'bg-tint-blue',
    icon: 'bg-blue-600/12 text-info-fg',
    accent: 'bg-blue-600',
    text: 'text-info-fg',
  },
  red: {
    tint: 'bg-tint-red',
    icon: 'bg-red-600/10 text-conflict-fg',
    accent: 'bg-red-600',
    text: 'text-conflict-fg',
  },
  navy: {
    tint: 'bg-tint-navy',
    icon: 'bg-navy-900/10 text-navy-800',
    accent: 'bg-navy-800',
    text: 'text-navy-800',
  },
}

export function IconChip({ icon: Icon, tone = 'navy', className }) {
  return (
    <span
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-lg',
        tones[tone].icon,
        className,
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </span>
  )
}

export function StatCard({ icon, label, value, hint, tone = 'navy', to }) {
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn('absolute inset-x-0 top-0 h-0.5', tones[tone].accent)}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-small font-semibold text-muted">{label}</p>
        <IconChip icon={icon} tone={tone} />
      </div>
      <p className="mt-3 text-figure text-[2.25rem] leading-none font-bold tracking-tight text-ink">
        {value}
      </p>
      {hint && <p className="mt-2 text-small text-muted">{hint}</p>}
    </>
  )
  const base =
    'relative block overflow-hidden rounded-xl border border-line bg-surface p-5 shadow-card'
  return to ? (
    <Link
      to={to}
      className={cn(
        base,
        'transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-raised',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  )
}

export function ActionCard({ icon, title, body, to, tone = 'teal' }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-4 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised"
    >
      <IconChip icon={icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-ink">{title}</span>
        <span className="block text-small text-muted">{body}</span>
      </span>
      <ArrowRight
        className="size-4 shrink-0 text-faint transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-teal-700"
        aria-hidden="true"
      />
    </Link>
  )
}

export function SectionCard({
  id,
  icon,
  title,
  count,
  note,
  tone = 'navy',
  action,
  children,
  className,
}) {
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'overflow-hidden rounded-xl border border-line bg-surface shadow-card',
        className,
      )}
    >
      <header
        className={cn(
          'flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5',
          tones[tone].tint,
        )}
      >
        {icon && <IconChip icon={icon} tone={tone} className="size-8 rounded-md [&_svg]:size-4" />}
        <h2 id={id} className="min-w-0 flex-1 text-h4">
          {title}
          {count != null && (
            <span className="ml-2 text-figure text-small font-semibold text-muted">{count}</span>
          )}
        </h2>
        {note && <p className="text-caption text-muted">{note}</p>}
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  )
}

export function StatusPanel({ tone = 'amber', icon: Icon, title, children, action }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border p-4',
        tones[tone].tint,
        {
          'border-warning-line': tone === 'amber',
          'border-conflict-line': tone === 'red',
          'border-info-line': tone === 'blue',
          'border-teal-100': tone === 'teal',
          'border-line': tone === 'navy',
        },
      )}
    >
      {Icon && <IconChip icon={Icon} tone={tone} />}
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-body font-semibold text-ink">{title}</p>
        {children && <p className="text-body text-small">{children}</p>}
      </div>
      {action}
    </div>
  )
}

export function InfoTile({ label, children, className }) {
  return (
    <div className={cn('rounded-lg bg-subtle/70 px-3.5 py-3', className)}>
      <dt className="text-caption font-semibold text-muted">{label}</dt>
      <dd className="mt-0.5 text-body font-semibold text-ink">{children}</dd>
    </div>
  )
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-eyebrow">{eyebrow}</p>}
        <h1 className={cn('text-h1', eyebrow && 'mt-1')}>{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-body-lg text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
