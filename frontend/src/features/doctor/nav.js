import { LayoutDashboard, Pill, Stethoscope, UserRound, Users } from 'lucide-react'

/** Minimal doctor workspace sidebar (5 primary sections). Lab tests live inside consultations/prescriptions. */
export const doctorNav = [
  { to: '/doctor', key: 'nav.dashboard', icon: LayoutDashboard, end: true },
  { to: '/doctor/patients', key: 'nav.patients', icon: Users },
  { to: '/doctor/consultations', key: 'nav.consultations', icon: Stethoscope },
  { to: '/doctor/prescriptions', key: 'nav.prescriptions', icon: Pill },
  { to: '/doctor/profile', key: 'nav.profile', icon: UserRound },
]
