import {
  FileText,
  History,
  IdCard,
  LayoutDashboard,
  MessageSquareText,
  Pill,
  Settings,
  Share2,
} from 'lucide-react'

export const patientNav = [
  { to: '/app', key: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/documents', key: 'nav.documents', icon: FileText },
  { to: '/app/prescriptions', key: 'nav.prescriptions', icon: Pill },
  { to: '/app/timeline', key: 'nav.timeline', icon: History },
  { to: '/app/passport', key: 'nav.passport', icon: IdCard },
  { to: '/app/assistant', key: 'nav.assistant', icon: MessageSquareText },
  { to: '/app/share', key: 'nav.share', icon: Share2 },
  { to: '/app/settings', key: 'nav.settings', icon: Settings },
]
