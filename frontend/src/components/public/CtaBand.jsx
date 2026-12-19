import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function CtaBand() {
  const { t } = useTranslation('public')
  return (
    <section className="border-t border-line bg-teal-50">
      <div className="container-page section-y flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-h1">{t('home.cta.title')}</h2>
          <p className="mt-3 text-body text-body-lg">{t('home.cta.body')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/register">
              {t('home.cta.primary')} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link to="/login">{t('home.cta.secondary')}</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
