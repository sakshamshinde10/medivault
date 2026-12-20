import { ArrowLeft, Ban, FileQuestion, ShieldOff, TimerOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { Button } from '@/components/ui/button'

const ICON = {
  REVOKED: ShieldOff,
  EXPIRED: TimerOff,
  DENIED: Ban,
  INVALID: FileQuestion,
  SESSION: ShieldOff,
}

export function Unavailable({ outcome, extra }) {
  const { t } = useTranslation('clinic')
  const Icon = ICON[outcome] ?? Ban
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-surface">
      <EmptyState
        as="h1"
        icon={Icon}
        title={t(`access.${outcome}.title`)}
        description={t(`access.${outcome}.body`)}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="secondary">
              <Link to="/doctor/patients">
                <ArrowLeft aria-hidden="true" />
                {t('access.back')}
              </Link>
            </Button>
            {extra}
          </div>
        }
      />
    </div>
  )
}
