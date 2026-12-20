import { useState } from 'react'
import { Lock, Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils/cn'
import { formatClock, useSessionClock } from '../useViewingSession'
import { CloseSessionDialog } from './CloseSessionDialog'

/** Session timer, the always-available Close action, and the warning before time runs out. */
export function SessionControls({ compact = false }) {
  const { t } = useTranslation('clinic')
  const { session, remaining, warning, limitedByTotal, stayActive } = useSessionClock()
  const [confirming, setConfirming] = useState(false)
  if (!session) return null

  return (
    <>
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
        <Button variant="dark" size="sm" onClick={() => setConfirming(true)}>
          <Lock aria-hidden="true" />
          <span className={compact ? 'hidden sm:inline' : undefined}>{t('session.close')}</span>
        </Button>
      </div>
      <CloseSessionDialog open={confirming} onOpenChange={setConfirming} />
      <Dialog open={warning && !confirming} onOpenChange={(open) => !open && stayActive()}>
        <DialogContent className="max-w-sm" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{t('session.warnTitle')}</DialogTitle>
            <DialogDescription>
              {t(limitedByTotal ? 'session.warnTotal' : 'session.warnIdle', {
                time: formatClock(remaining),
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirming(true)}>
              {t('session.close')}
            </Button>
            {!limitedByTotal && <Button onClick={stayActive}>{t('session.stay')}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
