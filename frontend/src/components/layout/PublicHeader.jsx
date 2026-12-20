import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'
import { Navigation15 } from '@/components/ui/navigation-15'
import { selectIsAuthenticated, selectRole } from '@/features/auth/authSlice'
import { homeForRole } from '@/features/auth/paths'
import { navLinks } from '@/features/public/content'
import { cn } from '@/lib/utils/cn'

export function PublicHeader() {
  const { t } = useTranslation('public')
  const { t: ta } = useTranslation('auth')
  const { pathname } = useLocation()
  const isAuthenticated = useSelector(selectIsAuthenticated)
  const role = useSelector(selectRole)
  // The menu is open only for the page it was opened on, so navigating closes it.
  const [openAt, setOpenAt] = useState(null)
  const open = openAt === pathname
  const setOpen = (value) => setOpenAt(value ? pathname : null)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpenAt(null)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b transition-all duration-200',
        scrolled || open
          ? 'border-line/90 bg-surface/90 shadow-xs backdrop-blur-md'
          : 'border-transparent bg-canvas/75 backdrop-blur-sm',
      )}
    >
      <div className="container-page flex h-[4.25rem] items-center justify-between gap-6">
        <Logo />

        <Navigation15
          links={navLinks}
          ariaLabel={t('nav.label')}
          translate={t}
          className="hidden md:flex"
        />

        <div className="hidden items-center gap-2.5 md:flex">
          <LanguageSwitcher />
          {isAuthenticated ? (
            <Button asChild size="sm" className="rounded-full px-4 shadow-xs">
              <Link to={homeForRole(role)}>{ta('session.dashboard')}</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="rounded-full px-3.5 text-navy-900 hover:bg-subtle">
                <Link to="/login">{t('nav.signIn')}</Link>
              </Button>
              <Button
                asChild
                size="sm"
                className="rounded-full px-4 shadow-xs transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-raised"
              >
                <Link to="/register">{t('nav.getStarted')}</Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          className="grid size-11 place-items-center rounded-md text-ink hover:bg-subtle md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
          onClick={() => setOpen(!open)}
        >
          {open ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-canvas md:hidden">
          <div className="container-page flex flex-col gap-1 py-4">
            <nav aria-label={t('nav.label')} className="flex flex-col">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center rounded-md px-3 text-base font-semibold',
                      isActive ? 'bg-subtle text-ink' : 'text-body',
                    )
                  }
                >
                  {t(link.key)}
                </NavLink>
              ))}
            </nav>
            <div className="mt-3 flex items-center gap-2 border-t border-line pt-4">
              {isAuthenticated ? (
                <Button asChild className="flex-1">
                  <Link to={homeForRole(role)}>{ta('session.dashboard')}</Link>
                </Button>
              ) : (
                <>
                  <Button asChild variant="secondary" className="flex-1">
                    <Link to="/login">{t('nav.signIn')}</Link>
                  </Button>
                  <Button asChild className="flex-1">
                    <Link to="/register">{t('nav.getStarted')}</Link>
                  </Button>
                </>
              )}
            </div>
            <div className="mt-1">
              <LanguageSwitcher />
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
