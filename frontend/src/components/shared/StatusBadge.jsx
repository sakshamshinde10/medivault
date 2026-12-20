import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CircleDashed,
  Loader2,
  ShieldOff,
  TimerOff,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

const config = {
  extracted: { tone: 'neutral', icon: CircleDashed, label: 'verification.extracted' },
  confirmed: { tone: 'success', icon: CheckCircle2, label: 'verification.confirmed' },
  needsReview: { tone: 'warning', icon: AlertTriangle, label: 'status.needsReview' },
  conflict: { tone: 'conflict', icon: AlertTriangle, label: 'status.conflict' },
  failed: { tone: 'conflict', icon: AlertTriangle, label: 'status.failed' },
  processing: { tone: 'info', icon: Loader2, label: 'status.processing' },
  active: { tone: 'success', icon: Clock, label: 'status.active' },
  revoked: { tone: 'conflict', icon: ShieldOff, label: 'status.revoked' },
  expired: { tone: 'neutral', icon: TimerOff, label: 'status.expired' },
}

/** Status is always an icon plus a word, never colour alone. */
export function StatusBadge({ status, className }) {
  const { t } = useTranslation('health')
  const entry = config[status]
  if (!entry) return null
  const Icon = entry.icon
  return (
    <Badge tone={entry.tone} className={className}>
      <Icon aria-hidden="true" className={status === 'processing' ? 'animate-spin' : undefined} />
      {t(entry.label)}
    </Badge>
  )
}
