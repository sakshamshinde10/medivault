import { IconChip } from '@/components/shared/surfaces'
import { cn } from '@/lib/utils/cn'

/** One dated event: a compact card hanging off the timeline rail. */
export function TimelineEventRow({
  date,
  icon,
  tone = 'navy',
  title,
  detail,
  badge,
  last = false,
  className,
}) {
  return (
    <li className={cn('relative pl-12', className)} data-reveal>
      {!last && (
        <span
          className="absolute top-10 bottom-[-1rem] left-5 w-px bg-line-strong/70"
          aria-hidden="true"
        />
      )}
      <IconChip
        icon={icon}
        tone={tone}
        className="absolute top-3 left-0 z-10 size-10 ring-4 ring-canvas"
      />
      <div className="rounded-xl border border-line bg-surface p-4 shadow-card transition-shadow duration-200 hover:shadow-raised">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 text-body font-semibold text-ink">{title}</p>
          <time className="text-figure text-small font-semibold text-muted">{date}</time>
        </div>
        {detail && <p className="mt-1 text-figure text-small text-muted">{detail}</p>}
        {badge && <div className="mt-2.5">{badge}</div>}
      </div>
    </li>
  )
}
