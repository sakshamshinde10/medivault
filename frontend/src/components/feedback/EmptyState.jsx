import { Inbox } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils/cn'

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
  as: Heading = 'h3',
}) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <div className="mb-4 grid size-12 place-items-center rounded-md border border-line bg-subtle text-muted">
        <Icon className="size-5" aria-hidden="true" />
      </div>
      <Heading className="text-h4">{title ?? t('states.emptyTitle')}</Heading>
      {description && <p className="mt-1.5 max-w-sm text-body text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
