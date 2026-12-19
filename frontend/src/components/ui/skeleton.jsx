import { cn } from '@/lib/utils/cn'

/** Placeholder block shown while data loads. Size it with className. */
export function Skeleton({ className, ...props }) {
  return <div aria-hidden="true" className={cn('mv-skeleton rounded-md', className)} {...props} />
}
