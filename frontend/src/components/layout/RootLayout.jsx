import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AccessibilitySync } from '@/app/providers/AccessibilitySync'
import { Toaster } from '@/components/feedback/Toaster'
import { RouteFallback } from '@/components/feedback/RouteFallback'
import { PageTransition } from './PageTransition'
import { RouteAnnouncer } from './RouteAnnouncer'
import { ScrollManager } from './ScrollManager'

/** Wraps every route: skip link, scroll handling, page transition, lazy-route fallback, toasts. */
export function RootLayout() {
  const { t } = useTranslation()
  return (
    <>
      <AccessibilitySync />
      <a
        href="#main"
        className="sr-only-focusable fixed top-3 left-3 z-[70] rounded-md bg-navy-900 px-4 py-2 text-sm font-semibold text-white"
      >
        {t('a11y.skipToContent')}
      </a>
      <ScrollManager />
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
