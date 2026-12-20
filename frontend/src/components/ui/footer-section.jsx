import { Link } from 'react-router-dom'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { Logo } from '@/components/shared/Logo'

const QUICK_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'About Us', to: '/about' },
  { label: 'Features', to: '/features' },
  { label: 'How It Works', to: '/how-it-works' },
  { label: 'Privacy & Security', to: '/security' },
]

const PATIENT_RESOURCES = [
  { label: 'Health Records', to: '/app/documents' },
  { label: 'Prescriptions', to: '/app/prescriptions' },
  { label: 'Health Passport', to: '/app/passport' },
  { label: 'AI Health Assistant', to: '/app/assistant' },
  { label: 'Health Timeline', to: '/app/timeline' },
]

/**
 * MedPass public footer section.
 * Transparent logo blends seamlessly into the dark navy background.
 * Every link maps to a real, working route inside MedPass.
 */
export function MedPassFooter() {
  const year = new Date().getFullYear()

  return (
    <footer className="relative overflow-hidden border-t border-white/10 bg-navy-950 text-white">
      {/* Subtle MedPass teal/blue accent strip */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-teal-500 via-blue-500 to-teal-400"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 size-72 rounded-full bg-teal-500/10 blur-3xl"
      />

      <div className="container-page relative py-14 lg:py-16">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Branding */}
          <div className="space-y-4">
            <Logo to="/" tone="light" />
            <p className="max-w-xs text-small leading-relaxed text-white/75">
              Your health records, prescriptions and medical history — securely connected in one
              place.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-500/10 px-3 py-1 text-caption font-semibold text-teal-200">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
              Patient-controlled &amp; encrypted
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <nav aria-label="Quick links">
            <h2 className="text-caption font-bold tracking-wider text-teal-200 uppercase">
              Quick Links
            </h2>
            <ul className="mt-4 space-y-1.5">
              {QUICK_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex min-h-9 items-center text-small font-medium text-white/80 transition-colors hover:text-white"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 3: Patient Resources (Real Routes) */}
          <nav aria-label="Patient resources">
            <h2 className="text-caption font-bold tracking-wider text-teal-200 uppercase">
              Patient Resources
            </h2>
            <ul className="mt-4 space-y-1.5">
              {PATIENT_RESOURCES.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex min-h-9 items-center text-small font-medium text-white/80 transition-colors hover:text-white"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 4: Get Started */}
          <div>
            <h2 className="text-caption font-bold tracking-wider text-teal-200 uppercase">
              Get Started
            </h2>
            <p className="mt-4 text-small leading-relaxed text-white/75">
              Sign in to access your Health Passport, or create your patient account in seconds.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link
                to="/register"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-teal-500 px-4 text-small font-semibold text-navy-950 transition-colors hover:bg-teal-200"
              >
                Create account
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-10 items-center rounded-full border border-white/25 px-4 text-small font-semibold text-white transition-colors hover:bg-white/10"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Legal Strip */}
        <div className="mt-12 flex flex-col gap-4 border-t border-white/10 pt-6 text-caption text-white/65 md:flex-row md:items-center md:justify-between">
          <p>© {year} MedPass. All rights reserved.</p>
          <nav aria-label="Legal and policies" className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/security" className="transition-colors hover:text-white">
              Privacy Policy
            </Link>
            <Link to="/about" className="transition-colors hover:text-white">
              Terms &amp; About
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
