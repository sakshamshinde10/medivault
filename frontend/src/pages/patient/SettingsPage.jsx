import { Check, LogOut, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { languageChanged, selectLanguage } from '@/app/store/uiSlice'
import { Button } from '@/components/ui/button'
import { selectUser } from '@/features/auth/authSlice'
import { useSession } from '@/features/auth/useSession'
import { LANGUAGES } from '@/lib/constants'
import { cn } from '@/lib/utils/cn'

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-line bg-surface p-5 md:p-6">
      <h2 id={id} className="text-h3">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  const { t } = useTranslation('settings')
  const dispatch = useDispatch()
  const user = useSelector(selectUser)
  const language = useSelector(selectLanguage)
  const { end } = useSession()

  return (
    <div className="mx-auto max-w-3xl">
      <header>
        <h1 className="text-h1">{t('heading')}</h1>
        <p className="mt-1 text-body-lg text-muted">{t('subtitle')}</p>
      </header>

      <div className="mt-8 space-y-6">
        <Section id="set-profile" title={t('profile.title')}>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-small font-semibold text-muted">{t('profile.name')}</dt>
              <dd className="mt-0.5 text-body font-semibold text-ink">{user?.name}</dd>
            </div>
            <div>
              <dt className="text-small font-semibold text-muted">{t('profile.email')}</dt>
              <dd className="mt-0.5 text-body font-semibold break-all text-ink">{user?.email}</dd>
            </div>
          </dl>
          <p className="mt-4 text-caption text-muted">{t('profile.note')}</p>
        </Section>

        <Section id="set-health" title={t('health.title')}>
          <p className="text-body text-muted">{t('health.body')}</p>
          <Button asChild variant="secondary" className="mt-4">
            <Link to="/app/profile">{t('health.edit')}</Link>
          </Button>
        </Section>

        <Section id="set-language" title={t('language.title')}>
          <p className="text-body text-muted">{t('language.intro')}</p>
          <div
            role="radiogroup"
            aria-labelledby="set-language"
            className="mt-4 flex flex-wrap gap-2"
          >
            {LANGUAGES.map((l) => {
              const selected = l.code === language
              return (
                <label
                  key={l.code}
                  lang={l.code}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 text-small font-semibold text-ink has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-teal-600/20 md:min-h-10',
                    selected ? 'border-teal-600 bg-teal-50' : 'border-line-strong bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="language"
                    className="sr-only"
                    checked={selected}
                    onChange={() => dispatch(languageChanged(l.code))}
                  />
                  {selected && <Check className="size-4 text-teal-700" aria-hidden="true" />}
                  {l.nativeLabel}
                </label>
              )
            })}
          </div>
          <p className="mt-3 text-caption text-muted">{t('language.note')}</p>
        </Section>

        <Section id="set-privacy" title={t('privacy.title')}>
          <ul className="space-y-2 text-body">
            {['own', 'share', 'log'].map((k) => (
              <li key={k} className="flex items-start gap-2">
                <ShieldCheck className="mt-1 size-4 shrink-0 text-teal-700" aria-hidden="true" />
                {t(`privacy.points.${k}`)}
              </li>
            ))}
          </ul>
          <Button asChild variant="secondary" className="mt-4">
            <Link to="/app/share">{t('privacy.manage')}</Link>
          </Button>
        </Section>

        <Section id="set-session" title={t('session.title')}>
          <p className="text-body text-muted">{t('session.body')}</p>
          <Button variant="secondary" className="mt-4" onClick={end}>
            <LogOut aria-hidden="true" />
            {t('session.signOut')}
          </Button>
        </Section>
      </div>
    </div>
  )
}
