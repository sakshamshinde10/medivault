import { CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher'
import { Logo } from '@/components/shared/Logo'

/** Split screen for sign-in and registration: form on the left, reassurance on the right. */
export function AuthLayout({ children }) {
  const { t } = useTranslation('auth')
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_minmax(24rem,0.8fr)]">
      <div className="flex flex-col">
        <header className="flex items-center justify-between px-5 py-4 md:px-10">
          <Logo />
          <LanguageSwitcher />
        </header>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-8 md:px-0">
          {children}
        </main>
      </div>
      <aside className="hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-center">
        <div className="max-w-sm">
          <h2 className="text-h1 !text-white">{t('side.title')}</h2>
          <p className="mt-4 text-body-lg !text-white/80">{t('side.body')}</p>
          <ul className="mt-8 space-y-3">
            {['p1', 'p2', 'p3'].map((k) => (
              <li key={k} className="flex items-start gap-3 text-body font-medium !text-white">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-300" aria-hidden="true" />
                {t(`side.${k}`)}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  )
}
