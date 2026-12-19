import { AlertTriangle, RotateCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'

export function ErrorState({ title, description, onRetry, className }) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center px-6 py-12 text-center', className)}
    >
      <div className="mb-4 grid size-12 place-items-center rounded-md border border-conflict-line bg-conflict-bg text-conflict-fg">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </div>
      <h3 className="text-h4">{title ?? t('states.errorTitle')}</h3>
      <p className="mt-1.5 max-w-sm text-body text-muted">{description ?? t('states.errorBody')}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-5" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          {t('actions.retry')}
        </Button>
      )}
    </div>
  )
}
