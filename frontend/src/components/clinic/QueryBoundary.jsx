import { ErrorState } from '@/components/feedback/ErrorState'
import { Skeleton } from '@/components/ui/skeleton'

/** Loading, failed and empty states for a list, so every page handles all three the same way. */
export function QueryBoundary({ query, empty, isEmpty, height = 'h-40', children }) {
  const { data, isLoading, isError, refetch } = query
  if (isLoading) return <Skeleton className={`${height} w-full`} aria-busy="true" />
  if (isError) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <ErrorState onRetry={refetch} />
      </div>
    )
  }
  if (!data) return null
  const nothing = isEmpty ? isEmpty(data) : Array.isArray(data) && data.length === 0
  if (nothing) return <div className="rounded-xl border border-line bg-surface">{empty}</div>
  return children(data)
}
