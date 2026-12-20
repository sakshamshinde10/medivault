import { Lock, Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import { formatClock, useCloseSession } from '../useViewingSession'

export function SessionControls({ compact = false, clock }) {
  const { t } = useTranslation('clinic')
  const { remaining, warning } = clock
  const closeNow = useCloseSession()
  return (
    <div className="flex items-center gap-2">
      <span
        role="timer"
        aria-label={t('session.timerLabel')}
        className={cn(
          'inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-small font-semibold tabular-nums',
          warning
            ? 'border-warning-line bg-warning-bg text-warning-fg'
            : 'border-line bg-surface text-body',
        )}
      >
        <Timer className="size-4" aria-hidden="true" />
        {formatClock(remaining)}
      </span>
      <Button variant="dark" size="sm" aria-label={t('session.close')} onClick={closeNow}>
        <Lock aria-hidden="true" />
        <span className={compact ? 'hidden sm:inline' : undefined}>{t('session.close')}</span>
      </Button>
    </div>
  )
}
