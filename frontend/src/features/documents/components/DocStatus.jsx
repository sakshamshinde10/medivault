import { CheckCircle2, ClipboardCheck, Loader2, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

const config = {
  processing: { tone: 'info', icon: Loader2, spin: true },
  ready: { tone: 'warning', icon: ClipboardCheck },
  confirmed: { tone: 'success', icon: CheckCircle2 },
  failed: { tone: 'conflict', icon: TriangleAlert },
}

/** One of four plain states. An icon and a word, never colour alone. */
export function DocStatus({ status, className }) {
  const { t } = useTranslation('documents')
  const { tone, icon: Icon, spin } = config[status]
  return (
    <Badge tone={tone} className={className}>
      <Icon aria-hidden="true" className={spin ? 'animate-spin' : undefined} />
      {t(`status.${status}`)}
    </Badge>
  )
}
