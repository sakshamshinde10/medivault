import {
  ClipboardCheck,
  FileUp,
  Flag,
  History,
  Languages,
  MessageSquareText,
  ScanSearch,
  ScrollText,
  Share2,
  ShieldCheck,
  Timer,
  Undo2,
  UserCheck,
  Lock,
} from 'lucide-react'

export const navLinks = [
  { to: '/features', key: 'nav.features' },
  { to: '/how-it-works', key: 'nav.how' },
  { to: '/security', key: 'nav.security' },
  { to: '/about', key: 'nav.about' },
]

export const steps = [
  { id: 'upload', icon: FileUp },
  { id: 'review', icon: ClipboardCheck },
  { id: 'understand', icon: History },
  { id: 'share', icon: Share2 },
]

export const featureList = [
  { id: 'extraction', icon: ScanSearch },
  { id: 'timeline', icon: History },
  { id: 'flags', icon: Flag },
  { id: 'plain', icon: Languages },
  { id: 'ask', icon: MessageSquareText },
  { id: 'sharing', icon: Share2 },
]

export const principles = [
  { id: 'consent', icon: UserCheck },
  { id: 'expiry', icon: Timer },
  { id: 'revoke', icon: Undo2 },
  { id: 'log', icon: ScrollText },
  { id: 'encryption', icon: Lock },
  { id: 'human', icon: ShieldCheck },
]
