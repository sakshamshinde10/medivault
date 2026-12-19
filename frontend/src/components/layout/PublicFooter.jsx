import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Logo } from '@/components/shared/Logo'
import { navLinks } from '@/features/public/content'

export function PublicFooter() {
  const { t } = useTranslation('public')
  return (
    <footer className="border-t border-line bg-surface">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-4 text-small text-muted">{t('footer.tagline')}</p>
        </div>
        <nav aria-label={t('footer.explore')}>
          <p className="text-eyebrow !text-muted">{t('footer.explore')}</p>
          <ul className="mt-4 space-y-1">
            {navLinks.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  className="inline-flex min-h-11 items-center text-body text-small font-semibold hover:text-ink md:min-h-9"
                >
                  {t(link.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t('footer.account')}>
          <p className="text-eyebrow !text-muted">{t('footer.account')}</p>
          <ul className="mt-4 space-y-1">
            <li>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center text-body text-small font-semibold hover:text-ink md:min-h-9"
              >
                {t('nav.signIn')}
              </Link>
            </li>
            <li>
              <Link
                to="/register"
                className="inline-flex min-h-11 items-center text-body text-small font-semibold hover:text-ink md:min-h-9"
              >
                {t('nav.getStarted')}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-5 text-caption text-muted md:flex-row md:items-center md:justify-between">
          <p>{t('footer.demoNote')}</p>
          <p>{t('footer.rights', { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  )
}
