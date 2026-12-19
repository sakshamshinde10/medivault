import { AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

/** Flags two records that disagree. Presents both sides; never picks a winner. */
export function ConflictNotice({ title, body, sources, action, className }) {
  return (
    <div
      className={cn(
        'rounded-md border border-l-4 border-conflict-line border-l-conflict-fg bg-conflict-bg p-4',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-conflict-fg" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-body font-semibold text-ink">{title}</p>
          <p className="mt-0.5 text-body text-small">{body}</p>
          {sources && <div className="mt-3 grid gap-2 sm:grid-cols-2">{sources}</div>}
          {action && <div className="mt-3 text-small font-semibold text-conflict-fg">{action}</div>}
        </div>
      </div>
    </div>
  )
}
