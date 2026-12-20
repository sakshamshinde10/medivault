import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Lock, LogOut, Menu } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useSessionClock } from '@/features/viewing/useViewingSession'
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo, LogoMark } from '@/components/shared/Logo'
import {
  AnimatedSidebarDrawer,
  AnimatedSidebarProvider,
  AnimatedSidebarRail,
} from '@/components/ui/animated-sidebar'
import { useAnimatedSidebar } from '@/components/ui/animated-sidebar-context'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { selectUser } from '@/features/auth/authSlice'
import { useSession } from '@/features/auth/useSession'
import { doctorNav } from '@/features/doctor/nav'
import { SessionControls } from '@/features/viewing/components/SessionControls'
import { cn } from '@/lib/utils/cn'

const initials = (name = '') =>
  name
    .split(' ')
    .filter((part) => /^\p{L}/u.test(part) && !/^(dr|dr\.)$/i.test(part))
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase()

function AccountMenu() {
  const { t } = useTranslation('clinic')
  const { t: ta } = useTranslation('auth')
  const user = useSelector(selectUser)
  const { end } = useSession()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('nav.account')}
        className="flex h-11 items-center gap-2 rounded-md pr-2 pl-1 hover:bg-subtle md:h-10"
      >
        <span className="grid size-8 place-items-center rounded-full bg-navy-900 text-xs font-bold text-white">
          {initials(user?.name)}
        </span>
        <span className="hidden max-w-36 truncate text-sm font-semibold text-ink sm:block">
          {user?.name}
        </span>
        <ChevronDown className="size-4 text-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>
          <span className="block text-sm font-semibold text-ink">{user?.name}</span>
          <span className="block font-normal">{user?.email ?? user?.phoneNumber}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={end}>
          <LogOut className="size-4" aria-hidden="true" />
          {ta('session.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function DoctorFrame() {
  const { t } = useTranslation('clinic')
  const { collapsed } = useAnimatedSidebar()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const viewing = useSelector((state) => state.viewing.session)

  const ended = useSelector((state) => state.viewing.endedReason)
  const navigate = useNavigate()
  const previousEnd = useRef(null)
  const clock = useSessionClock()
  useEffect(() => {
    if (ended && previousEnd.current !== ended) navigate('/doctor', { replace: true })
    previousEnd.current = ended
  }, [ended, navigate])
  if (viewing && !viewing.expiresAt) {
    return (
      <p role="status" className="p-6">
        {clock.error ? t('scan.errors.GENERIC') : t('scan.verifying')}
      </p>
    )
  }

  // While a patient's record is open the portal narrows to that record: no sidebar, no other
  // destinations, just the way back to it and the Close action.
  if (viewing) {
    return (
      <div key={viewing.id} className="min-h-svh">
        <header className="sticky top-0 z-30 flex h-[var(--mv-topbar-h)] items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur md:px-8 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Logo to={`/doctor/view/${viewing.id}`} />
            <Link
              to={`/doctor/view/${viewing.id}`}
              className="inline-flex min-h-11 min-w-0 items-center gap-1.5 truncate text-small font-semibold text-teal-700 hover:underline"
            >
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t('session.backTo', { name: viewing.patientName })}</span>
            </Link>
          </div>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <SessionControls compact clock={clock} />
          </div>
        </header>
        <main className="px-4 py-8 md:px-8 md:py-10">
          <div className="mx-auto max-w-[84rem]">
            <Outlet />
          </div>
        </main>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'min-h-svh transition-[padding-left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none md:pl-[4.75rem] print:pl-0',
        collapsed ? 'lg:pl-[4.75rem]' : 'lg:pl-[var(--mv-sidebar-w)]',
      )}
    >
      <AnimatedSidebarRail
        logo={<Logo to="/doctor" />}
        collapsedLogo={<LogoMark className="mx-auto size-11" />}
        items={doctorNav}
        label={t('nav.label')}
        translate={t}
      />

      <AnimatedSidebarDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        logo={<Logo to="/doctor" />}
        items={doctorNav}
        label={t('nav.label')}
        closeLabel={t('nav.closeMenu')}
        translate={t}
      />

      <header className="sticky top-0 z-20 flex h-[var(--mv-topbar-h)] items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur md:px-8 print:hidden">
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            aria-label={t('nav.openMenu')}
            onClick={() => setDrawerOpen(true)}
            className="grid size-11 place-items-center rounded-md text-ink hover:bg-subtle focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <Logo to="/doctor" />
        </div>
        <div className="ml-auto flex items-center gap-1">
          <LanguageSwitcher />
          <AccountMenu />
        </div>
      </header>

      <main className="px-4 py-8 md:px-8 md:py-10 print:p-0">
        <div className="mx-auto max-w-[84rem] print:max-w-none">
          <Outlet />
        </div>
      </main>
    </div>
  )
}

/** Signed-in frame for doctors with animated collapsible sidebar on desktop & drawer on mobile. */
export function DoctorShell() {
  return (
    <AnimatedSidebarProvider>
      <DoctorFrame />
    </AnimatedSidebarProvider>
  )
}
