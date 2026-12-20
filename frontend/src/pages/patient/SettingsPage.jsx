import {
  Accessibility,
  Check,
  Contrast,
  Ear,
  Eye,
  LogOut,
  ShieldCheck,
  Type,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import {
  accessibilitySet,
  languageChanged,
  selectAccessibility,
  selectLanguage,
  toastAdded,
} from '@/app/store/uiSlice'
import { Button } from '@/components/ui/button'
import { selectUser } from '@/features/auth/authSlice'
import { useSession } from '@/features/auth/useSession'
import { useUpdatePreferencesMutation } from '@/features/profile/profileApi'
import { LANGUAGES } from '@/lib/constants'
import { ACCESSIBILITY_OPTIONS } from '@/lib/constants/india'
import { cn } from '@/lib/utils/cn'

const OPTION_ICONS = {
  largeText: Type,
  highContrast: Contrast,
  screenReader: Eye,
  hearingSupport: Ear,
  mobilitySupport: Accessibility,
}

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id} className="rounded-xl border border-line bg-surface p-5 shadow-card md:p-6">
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
  const accessibility = useSelector(selectAccessibility)
  const { end } = useSession()
  const [updatePreferences, { isLoading: saving }] = useUpdatePreferencesMutation()

  const persistPreferences = async ({ nextLanguage, nextAccessibility, prevLanguage, prevAccessibility }) => {
    try {
      await updatePreferences({
        preferredLanguage: nextLanguage,
        accessibility: nextAccessibility,
      }).unwrap()
      dispatch(toastAdded({ title: t('accessibility.saved'), tone: 'success' }))
    } catch {
      // Roll back optimistic change if server save fails.
      if (prevLanguage !== undefined) dispatch(languageChanged(prevLanguage))
      if (prevAccessibility !== undefined) dispatch(accessibilitySet(prevAccessibility))
      dispatch(toastAdded({ title: t('accessibility.saveFailed'), tone: 'error' }))
    }
  }

  const handleLanguage = (code) => {
    if (code === language) return
    const prev = language
    dispatch(languageChanged(code))
    persistPreferences({
      nextLanguage: code,
      nextAccessibility: accessibility,
      prevLanguage: prev,
    })
  }

  const handleToggle = (key) => {
    const prev = accessibility
    const next = prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    dispatch(accessibilitySet(next))
    persistPreferences({
      nextLanguage: language,
      nextAccessibility: next,
      prevAccessibility: prev,
    })
  }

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
          {user?.patientCode && (
            <p className="mt-4 font-mono text-small font-semibold text-navy-900">
              MediVault ID: {user.patientCode}
            </p>
          )}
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
                    selected ? 'border-teal-600 bg-teal-50 text-teal-900' : 'border-line-strong bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    name="language"
                    className="sr-only"
                    checked={selected}
                    disabled={saving}
                    onChange={() => handleLanguage(l.code)}
                  />
                  {selected && <Check className="size-4 text-teal-700" aria-hidden="true" />}
                  {l.nativeLabel}
                </label>
              )
            })}
          </div>
          <p className="mt-3 text-caption text-muted">{t('language.note')}</p>
        </Section>

        <Section id="set-accessibility" title={t('accessibility.title')}>
          <p className="text-body text-muted">{t('accessibility.intro')}</p>
          <ul className="mt-4 divide-y divide-line">
            {ACCESSIBILITY_OPTIONS.map((key) => {
              const Icon = OPTION_ICONS[key] ?? Accessibility
              const enabled = accessibility.includes(key)
              const labelId = `a11y-label-${key}`
              const descId = `a11y-desc-${key}`
              return (
                <li
                  key={key}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border',
                        enabled
                          ? 'border-teal-600/30 bg-teal-50 text-teal-800'
                          : 'border-line bg-subtle text-muted',
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p id={labelId} className="text-body font-semibold text-ink">
                        {t(`accessibility.options.${key}.title`)}
                      </p>
                      <p id={descId} className="text-small text-muted">
                        {t(`accessibility.options.${key}.description`)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-labelledby={labelId}
                    aria-describedby={descId}
                    disabled={saving}
                    onClick={() => handleToggle(key)}
                    className={cn(
                      'inline-flex min-h-10 min-w-[5.25rem] items-center justify-center gap-1.5 rounded-full border px-3 text-small font-semibold transition-colors',
                      'focus-visible:ring-4 focus-visible:ring-teal-600/20 focus-visible:outline-none disabled:opacity-60',
                      enabled
                        ? 'border-teal-600 bg-teal-600 text-white hover:bg-teal-700'
                        : 'border-line-strong bg-subtle text-ink hover:bg-line',
                    )}
                  >
                    {enabled && <Check className="size-3.5" aria-hidden="true" />}
                    {enabled ? t('accessibility.on') : t('accessibility.off')}
                  </button>
                </li>
              )
            })}
          </ul>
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
