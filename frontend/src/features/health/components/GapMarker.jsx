import { CalendarOff } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

/** A neutral marker for a period with no documents. It states a fact; it does not alarm. */
export function GapMarker({ children, className }) {
  return (
    <li className={cn('grid grid-cols-[4.25rem_1.75rem_1fr] gap-x-2', className)}>
      <span />
      <div className="relative flex justify-center">
        <span
          className="absolute top-0 bottom-[-0.75rem] w-px border-l border-dashed border-line-strong"
          aria-hidden="true"
        />
        <span className="relative z-10 grid size-6 place-items-center rounded-full bg-canvas text-faint">
          <CalendarOff className="size-3.5" aria-hidden="true" />
        </span>
      </div>
      <p className="pb-5 text-small text-muted italic">{children}</p>
    </li>
  )
}
