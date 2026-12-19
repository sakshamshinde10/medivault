import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'

/** Shown while a lazy route chunk loads. */
export function RouteFallback() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t('states.loading')} className="container-page space-y-4 py-16">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-full max-w-xl" />
      <Skeleton className="h-4 w-full max-w-md" />
      <Skeleton className="mt-8 h-56 w-full" />
    </div>
  )
}
