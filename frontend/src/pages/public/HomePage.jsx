import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { HeroPreview } from '@/components/public/HeroPreview'
import { RevealGroup } from '@/components/public/RevealGroup'
import { Button } from '@/components/ui/button'
import { featureList, steps } from '@/features/public/content'
import { revealTextBlocks } from '@/lib/animations/textAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'

function Hero() {
  const { t } = useTranslation('public')
  const { t: tc } = useTranslation()
  const ref = useRef(null)
  useGsapContext(ref, () => revealTextBlocks(ref.current), [])

  return (
    <section
      ref={ref}
      className="container-page grid items-center gap-12 pt-12 pb-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-20 lg:pb-24"
    >
      <div>
        <p data-reveal className="text-eyebrow">
          {t('home.hero.eyebrow')}
        </p>
        <h1 data-reveal className="mt-4 text-display">
          {tc('app.tagline')}
        </h1>
        <p data-reveal className="mt-5 measure text-body text-body-lg">
          {t('home.hero.body')}
        </p>
        <div data-reveal className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/register">
              {t('home.hero.primary')} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link to="/how-it-works">{t('home.hero.secondary')}</Link>
          </Button>
        </div>
        <ul data-reveal className="mt-8 space-y-2.5">
          {['trust1', 'trust2', 'trust3'].map((k) => (
            <li key={k} className="flex items-start gap-2.5 text-body text-small font-medium">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden="true" />
              {t(`home.hero.${k}`)}
            </li>
          ))}
        </ul>
      </div>
      <div data-reveal>
        <HeroPreview />
      </div>
    </section>
  )
}

function Problem() {
  const { t } = useTranslation('public')
  return (
    <section className="border-y border-line bg-surface">
      <div className="container-page section-y">
        <p className="text-eyebrow">{t('home.problem.eyebrow')}</p>
        <h2 className="mt-3 max-w-3xl text-h1">{t('home.problem.title')}</h2>
        <RevealGroup className="mt-12 grid divide-y divide-line border-t border-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {['scattered', 'conflicting', 'sharing'].map((k, i) => (
            <div key={k} data-item className="py-8 md:px-8 md:first:pl-0 md:last:pr-0">
              <p className="text-figure text-small font-bold text-teal-700">0{i + 1}</p>
              <h3 className="mt-3 text-h3">{t(`home.problem.${k}.title`)}</h3>
              <p className="mt-2 text-body text-muted">{t(`home.problem.${k}.body`)}</p>
            </div>
          ))}
        </RevealGroup>
      </div>
    </section>
  )
}

function How() {
  const { t } = useTranslation('public')
  return (
    <section className="container-page section-y">
      <div className="max-w-2xl">
        <p className="text-eyebrow">{t('home.how.eyebrow')}</p>
        <h2 className="mt-3 text-h1">{t('home.how.title')}</h2>
        <p className="mt-3 text-body-lg text-muted">{t('home.how.intro')}</p>
      </div>
      <RevealGroup as="ol" className="mt-12 grid gap-10 md:grid-cols-4 md:gap-6">
        {steps.map(({ id, icon: Icon }, i) => (
          <li key={id} data-item className="relative">
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute top-5 left-14 hidden h-px w-[calc(100%-3.5rem)] bg-line-strong md:block"
              />
            )}
            <span className="relative grid size-10 place-items-center rounded-full bg-navy-900 text-white">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <p className="mt-4 text-figure text-small font-bold text-muted">0{i + 1}</p>
            <h3 className="mt-1 text-h3">{t(`steps.${id}.title`)}</h3>
            <p className="mt-2 text-body text-muted">{t(`steps.${id}.body`)}</p>
          </li>
        ))}
      </RevealGroup>
    </section>
  )
}

function Features() {
  const { t } = useTranslation('public')
  return (
    <section className="border-y border-line bg-surface">
      <div className="container-page section-y grid gap-12 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-eyebrow">{t('home.features.eyebrow')}</p>
          <h2 className="mt-3 text-h1">{t('home.features.title')}</h2>
          <p className="mt-3 text-body-lg text-muted">{t('home.features.intro')}</p>
          <Button asChild variant="secondary" className="mt-6">
            <Link to="/features">
              {t('nav.features')} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <RevealGroup as="ul" className="divide-y divide-line border-y border-line">
          {featureList.map(({ id, icon: Icon }) => (
            <li key={id} data-item className="flex gap-4 py-6">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-teal-50 text-teal-700">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-h4">{t(`features.${id}.title`)}</h3>
                <p className="mt-1 text-body text-muted">{t(`features.${id}.body`)}</p>
              </div>
            </li>
          ))}
        </RevealGroup>
      </div>
    </section>
  )
}

function SecurityBand() {
  const { t } = useTranslation('public')
  return (
    <section className="bg-navy-900 text-white">
      <div className="container-page section-y grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-end">
        <div>
          <p className="text-eyebrow !text-teal-300">{t('home.security.eyebrow')}</p>
          <h2 className="mt-3 max-w-2xl text-h1 !text-white">{t('home.security.title')}</h2>
          <p className="mt-4 max-w-xl text-body-lg !text-white/80">{t('home.security.body')}</p>
        </div>
        <div className="lg:justify-self-end">
          <Button asChild variant="secondary" size="lg">
            <Link to="/security">
              {t('home.security.learn')} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

export default function HomePage() {
  return (
    <>
      <Hero />
      <Problem />
      <How />
      <Features />
      <SecurityBand />
      <CtaBand />
    </>
  )
}
