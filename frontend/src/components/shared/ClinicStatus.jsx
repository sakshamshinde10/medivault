import {
  AlertTriangle,
  Ban,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  FileCheck2,
  Layers,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

/*
 * One vocabulary for every record a doctor creates. Colour is never the only signal: each state
 * has an icon and a word. Amber = draft, green = signed or completed, red = cancelled.
 */
const STATUS = {
  draft: { tone: 'warning', icon: CircleDashed },
  finalised: { tone: 'info', icon: FileCheck2 },
  signed: { tone: 'success', icon: BadgeCheck },
  cancelled: { tone: 'conflict', icon: Ban },
  superseded: { tone: 'neutral', icon: Layers },
  issued: { tone: 'info', icon: Send },
  completed: { tone: 'success', icon: CheckCircle2 },
  upcoming: { tone: 'info', icon: CalendarClock },
  overdue: { tone: 'warning', icon: AlertTriangle },
  scheduled: { tone: 'info', icon: CalendarClock },
}

export function ClinicStatusBadge({ status, className }) {
  const { t } = useTranslation('clinic')
  const entry = STATUS[status]
  if (!entry) return null
  const Icon = entry.icon
  return (
    <Badge tone={entry.tone} className={className}>
      <Icon aria-hidden="true" />
      {t(`status.${status}`)}
    </Badge>
  )
}

const SOURCE = {
  patientReported: { tone: 'info', icon: UserRound },
  aiExtracted: { tone: 'warning', icon: Sparkles },
  patientConfirmed: { tone: 'success', icon: ShieldCheck },
  doctorConfirmed: { tone: 'brand', icon: BadgeCheck },
  document: { tone: 'neutral', icon: FileCheck2 },
}

/** Where a fact came from, so a doctor never mistakes AI-extracted text for something verified. */
export function SourceBadge({ source, className }) {
  const { t } = useTranslation('clinic')
  const entry = SOURCE[source]
  if (!entry) return null
  const Icon = entry.icon
  return (
    <Badge tone={entry.tone} className={className}>
      <Icon aria-hidden="true" />
      {t(`source.${source}`)}
    </Badge>
  )
}
