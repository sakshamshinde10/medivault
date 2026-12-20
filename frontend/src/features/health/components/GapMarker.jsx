import { CalendarOff } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

/** A neutral marker for a period with no documents. It states a fact; it does not alarm. */
export function GapMarker({ children, className }) {
  return (
    <li className={cn('relative pl-12', className)} data-reveal>
      <span
        className="absolute top-0 bottom-[-1rem] left-5 w-px border-l border-dashed border-line-strong"
        aria-hidden="true"
      />
      <span className="absolute top-0.5 left-2.5 z-10 grid size-5 place-items-center rounded-full bg-canvas text-faint ring-4 ring-canvas">
        <CalendarOff className="size-3.5" aria-hidden="true" />
      </span>
      <p className="rounded-lg border border-dashed border-line-strong px-3 py-1.5 text-small text-muted">
        {children}
      </p>
    </li>
  )
}
