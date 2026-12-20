import { useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { useSelector } from 'react-redux'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo } from '@/components/shared/Logo'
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
import { DocumentWatcher } from '@/features/documents/components/DocumentWatcher'
import { patientNav } from '@/features/patient/nav'
import { cn } from '@/lib/utils/cn'

const initials = (name = '') =>
  name
    .split(' ')
    .filter((part) => /^\p{L}/u.test(part))
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase()

function NavItems({ onNavigate }) {
  const { t } = useTranslation('patient')
  return (
    <nav aria-label={t('nav.label')} className="flex flex-col gap-1">
      {patientNav.map(({ to, key, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors md:min-h-10',
              isActive ? 'bg-teal-50 text-teal-800' : 'text-body hover:bg-subtle hover:text-ink',
            )
          }
        >
          <Icon className="size-[18px] shrink-0" aria-hidden="true" />
          {t(key)}
        </NavLink>
      ))}
    </nav>
  )
}

function AccountMenu() {
  const { t } = useTranslation('patient')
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
          <span className="block font-normal">{user?.email}</span>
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

/** Signed-in frame for patients: fixed sidebar on desktop, drawer on small screens. */
export function AppShell() {
  const { t } = useTranslation('patient')
  const { pathname } = useLocation()
  // The drawer is open only for the page it was opened on, so navigating closes it.
  const [openAt, setOpenAt] = useState(null)
  const open = openAt === pathname

  return (
    <div className="min-h-svh lg:pl-[var(--mv-sidebar-w)] print:pl-0">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--mv-sidebar-w)] flex-col border-r border-line bg-surface lg:flex print:hidden">
        <div className="flex h-[var(--mv-topbar-h)] items-center px-5">
          <Logo />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">
          <NavItems />
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-[var(--mv-topbar-h)] items-center justify-between gap-3 border-b border-line bg-canvas/90 px-4 backdrop-blur md:px-8 print:hidden">
        <div className="flex items-center gap-2 lg:hidden">
          <DialogPrimitive.Root open={open} onOpenChange={(v) => setOpenAt(v ? pathname : null)}>
            <DialogPrimitive.Trigger
              aria-label={t('nav.openMenu')}
              className="grid size-11 place-items-center rounded-md text-ink hover:bg-subtle"
            >
              <Menu className="size-5" aria-hidden="true" />
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="mv-overlay fixed inset-0 z-40 bg-navy-950/40" />
              <DialogPrimitive.Content
                aria-describedby={undefined}
                className="mv-drawer fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-surface shadow-pop"
              >
                <div className="flex h-[var(--mv-topbar-h)] items-center justify-between px-4">
                  <DialogPrimitive.Title className="sr-only">
                    {t('nav.label')}
                  </DialogPrimitive.Title>
                  <Logo />
                  <DialogPrimitive.Close
                    aria-label={t('nav.closeMenu')}
                    className="grid size-11 place-items-center rounded-md hover:bg-subtle"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </DialogPrimitive.Close>
                </div>
                <div className="flex-1 overflow-y-auto px-3 py-3">
                  <NavItems onNavigate={() => setOpenAt(null)} />
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
          <span className="lg:hidden">
            <Logo />
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <LanguageSwitcher />
          <AccountMenu />
        </div>
      </header>

      <main className="px-4 py-8 md:px-8 md:py-10 print:p-0">
        <div className="mx-auto max-w-[84rem]">
          <DocumentWatcher />
          <Outlet />
        </div>
      </main>
    </div>
  )
}
