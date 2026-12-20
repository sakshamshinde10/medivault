import { Lock } from 'lucide-react'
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
import { useCloseSession, useViewing } from '../useViewingSession'

export function CloseSessionDialog({ open, onOpenChange }) {
  const { t } = useTranslation('clinic')
  const { session } = useViewing()
  const { closeNow, isClosing } = useCloseSession()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('session.confirmTitle')}</DialogTitle>
          <DialogDescription>
            {t('session.confirmBody', { name: session?.patientName })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={isClosing}>
            {t('session.keepOpen')}
          </Button>
          <Button variant="dark" onClick={closeNow} loading={isClosing}>
            <Lock aria-hidden="true" />
            {t('session.confirmClose')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
