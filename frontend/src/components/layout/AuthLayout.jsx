import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { RouteFallback } from '@/components/feedback/RouteFallback'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo } from '@/components/shared/Logo'
import { AuthShowcase } from '@/features/auth/components/AuthShowcase'
import '@/styles/auth.css'

export default function AuthLayout() {
  return (
    <div className="auth-layout">
      <div className="auth-form-panel">
        <header className="flex items-center justify-between gap-2 px-5 py-4 sm:px-8 lg:px-9">
          <Logo />
          <LanguageSwitcher />
        </header>
        <main className="auth-form-region">
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <div className="auth-showcase-panel">
        <AuthShowcase />
      </div>
    </div>
  )
}
