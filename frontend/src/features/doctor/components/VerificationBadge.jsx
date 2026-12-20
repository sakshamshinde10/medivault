import { BadgeCheck, CircleHelp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

/**
 * Verification is a labelled demonstration: no medical-council lookup exists in this build, so the
 * badge says so instead of implying a real check.
 */
export function VerificationBadge({ verification }) {
  const { t } = useTranslation('clinic')
  if (!verification) return null
  const ok = verification.status === 'demoVerified'
  const Icon = ok ? BadgeCheck : CircleHelp
  return (
    <Badge tone={ok ? 'info' : 'warning'}>
      <Icon aria-hidden="true" />
      {t(ok ? 'verification.demoVerified' : 'verification.unverified')}
    </Badge>
  )
}
