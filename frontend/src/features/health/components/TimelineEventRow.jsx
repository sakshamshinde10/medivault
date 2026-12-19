import { cn } from '@/lib/utils/cn'

/** One dated entry on the health timeline: date rail, marker, title, detail and optional status. */
export function TimelineEventRow({
  date,
  icon: Icon,
  title,
  detail,
  badge,
  last = false,
  className,
}) {
  return (
    <li className={cn('grid grid-cols-[4.25rem_1.75rem_1fr] gap-x-2', className)}>
      <time className="pt-1.5 text-right text-figure text-small font-semibold text-muted">
        {date}
      </time>
      <div className="relative flex justify-center">
        {!last && (
          <span className="absolute top-8 bottom-[-0.75rem] w-px bg-line" aria-hidden="true" />
        )}
        <span className="relative z-10 mt-0.5 grid size-7 place-items-center rounded-full border border-line-strong bg-surface text-navy-800">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
      </div>
      <div className="min-w-0 pb-5">
        <p className="text-body font-semibold text-ink">{title}</p>
        {detail && <p className="mt-0.5 text-figure text-small text-muted">{detail}</p>}
        {badge && <div className="mt-2">{badge}</div>}
      </div>
    </li>
  )
}
