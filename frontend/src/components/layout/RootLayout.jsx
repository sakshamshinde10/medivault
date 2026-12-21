import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AccessibilitySync } from '@/app/providers/AccessibilitySync'
import { Toaster } from '@/components/feedback/Toaster'
import { RouteFallback } from '@/components/feedback/RouteFallback'
import { PageTransition } from './PageTransition'
import { RouteAnnouncer } from './RouteAnnouncer'

/** Wraps every route: skip link, scroll handling, page transition, lazy-route fallback, toasts. */
export function RootLayout() {
  const { t } = useTranslation()
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return (
    <>
      <AccessibilitySync />
      <a
        href="#main"
        className="sr-only-focusable fixed top-3 left-3 z-[70] rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white"
      >
        {t('a11y.skipToContent')}
      </a>
      <RouteAnnouncer />
      <div id="main" tabIndex={-1} className="outline-none">
        <PageTransition>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </PageTransition>
      </div>
      <Toaster />
    </>
  )
}
