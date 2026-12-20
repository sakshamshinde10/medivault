import {
  CalendarClock,
  FileSignature,
  FlaskConical,
  History,
  LayoutDashboard,
  Pill,
  Stethoscope,
  UserRound,
  Users,
} from 'lucide-react'

/** Doctor workspace sidebar. Labels are keys in the `clinic` namespace. */
export const doctorNav = [
  { to: '/doctor', key: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/doctor/patients', key: 'nav.patients', icon: Users },
  { to: '/doctor/consultations', key: 'nav.consultations', icon: Stethoscope },
  { to: '/doctor/prescriptions', key: 'nav.prescriptions', icon: Pill },
  { to: '/doctor/lab-orders', key: 'nav.labOrders', icon: FlaskConical },
  { to: '/doctor/follow-ups', key: 'nav.followUps', icon: CalendarClock },
  { to: '/doctor/documents', key: 'nav.documents', icon: FileSignature },
  { to: '/doctor/audit', key: 'nav.audit', icon: History },
  { to: '/doctor/profile', key: 'nav.profile', icon: UserRound },
]
