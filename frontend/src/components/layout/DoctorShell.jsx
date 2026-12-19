import { LogOut } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo } from '@/components/shared/Logo'
import { Button } from '@/components/ui/button'
import { useSession } from '@/features/auth/useSession'

export function DoctorShell() {
  const { t } = useTranslation('auth')
  const { end } = useSession()
  return (
    <div className="min-h-svh">
      <header className="border-b border-line bg-surface">
        <div className="container-page flex h-16 items-center justify-between">
          <Logo to="/doctor" />
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Button variant="secondary" size="sm" onClick={end}>
              <LogOut aria-hidden="true" />
              {t('session.signOut')}
            </Button>
          </div>
        </div>
      </header>
      <main className="container-page py-8 md:py-12">
        <Outlet />
      </main>
    </div>
  )
}
