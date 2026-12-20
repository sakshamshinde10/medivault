import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function CtaBand() {
  const { t } = useTranslation('public')
  return (
    <section className="relative overflow-hidden border-t border-teal-600/20 bg-gradient-to-br from-teal-50 via-surface to-teal-100/50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 size-80 rounded-full bg-teal-200/35 blur-3xl"
      />
      <div className="container-page section-y relative flex flex-col items-start gap-8 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-h1 tracking-tight text-navy-900">{t('home.cta.title')}</h2>
          <p className="mt-3 text-body-lg leading-relaxed text-body">{t('home.cta.body')}</p>
        </div>
        <div className="flex flex-wrap gap-3.5">
          <Button
            asChild
            size="lg"
            className="rounded-full px-6 shadow-raised transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pop"
          >
            <Link to="/register">
              {t('home.cta.primary')} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button
            asChild
            variant="secondary"
            size="lg"
            className="rounded-full border-line-strong bg-surface px-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5"
          >
            <Link to="/login">{t('home.cta.secondary')}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
