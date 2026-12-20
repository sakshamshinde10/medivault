import { useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  FolderOpen,
  Lock,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { HeroPreview } from '@/components/public/HeroPreview'
import { RevealGroup } from '@/components/public/RevealGroup'
import { VaultFlowDiagram } from '@/components/public/VaultFlowDiagram'
import { Button } from '@/components/ui/button'
import { featureList, steps } from '@/features/public/content'
import { revealTextBlocks } from '@/lib/animations/textAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'

const PROBLEM_ICONS = {
  scattered: FolderOpen,
  conflicting: AlertTriangle,
  sharing: ShieldOff,
}

function Hero() {
  const { t } = useTranslation('public')
  const { t: tc } = useTranslation()
  const ref = useRef(null)
  useGsapContext(ref, () => revealTextBlocks(ref.current), [])

  const tagline = tc('app.tagline')
  const parts = tagline.split('.')
  const hasTwoParts = parts.length >= 2 && parts[1].trim().length > 0

  return (
    <section
      ref={ref}
      className="relative overflow-hidden border-b border-line/70 bg-gradient-to-b from-surface via-canvas to-canvas"
    >
      {/* Subtle grid texture & ambient brand glows */}
      <div aria-hidden="true" className="mv-grid-bg pointer-events-none absolute inset-0 opacity-70" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/4 size-[34rem] rounded-full bg-teal-200/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 size-[28rem] rounded-full bg-navy-900/[0.04] blur-3xl"
      />

      <div className="container-page relative grid items-center gap-14 pt-12 pb-20 lg:grid-cols-[1.06fr_1fr] lg:gap-16 lg:pt-20 lg:pb-28">
        <div>
          <p
            data-reveal
            className="inline-flex items-center gap-2 rounded-full border border-teal-600/25 bg-teal-50/90 px-3.5 py-1.5 text-caption font-bold tracking-wider text-teal-800 uppercase shadow-xs"
          >
            <span className="size-2 rounded-full bg-teal-500" aria-hidden="true" />
            {t('home.hero.eyebrow')}
          </p>

          <h1
            data-reveal
            className="mt-5 text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.08] font-bold tracking-[-0.03em] text-navy-900"
          >
            {hasTwoParts ? (
              <>
                {parts[0].trim()}.{' '}
                <span className="text-teal-700">{parts.slice(1).join('.').trim()}</span>
              </>
            ) : (
              tagline
            )}
          </h1>

          <p
            data-reveal
            className="mt-5 max-w-xl text-body-lg leading-relaxed text-body"
          >
            {t('home.hero.body')}
          </p>

          <div data-reveal className="mt-8 flex flex-wrap gap-3.5">
            <Button
              asChild
              size="lg"
              className="rounded-full px-6 shadow-raised transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pop"
            >
              <Link to="/register">
                {t('home.hero.primary')} <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              size="lg"
              className="rounded-full border-line-strong bg-surface/90 px-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-navy-700/40"
            >
              <Link to="/how-it-works">{t('home.hero.secondary')}</Link>
            </Button>
          </div>

          <ul
            data-reveal
            className="mt-9 grid gap-2.5 border-t border-line/80 pt-6 sm:grid-cols-3 sm:gap-4"
          >
            {['trust1', 'trust2', 'trust3'].map((k) => (
              <li
                key={k}
                className="flex items-start gap-2 text-small leading-snug font-medium text-navy-900"
              >
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
                <span>{t(`home.hero.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div data-reveal>
          <HeroPreview />
        </div>
      </div>
    </section>
  )
}

function Problem() {
  const { t } = useTranslation('public')
  return (
    <section className="relative bg-surface">
      <div className="container-page section-y">
        <div className="max-w-3xl">
          <p className="text-eyebrow">{t('home.problem.eyebrow')}</p>
          <h2 className="mt-3 text-h1 tracking-tight text-navy-900">{t('home.problem.title')}</h2>
        </div>

        <RevealGroup className="mt-12 grid gap-6 md:grid-cols-3">
          {['scattered', 'conflicting', 'sharing'].map((k, i) => {
            const Icon = PROBLEM_ICONS[k]
            return (
              <article
                key={k}
                data-item
                className="group relative flex h-full flex-col rounded-2xl border border-line bg-canvas/55 p-7 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-teal-600/35 hover:bg-surface hover:shadow-raised"
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-xl bg-surface text-teal-700 shadow-xs ring-1 ring-line transition-colors group-hover:bg-teal-50 group-hover:ring-teal-600/25">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-small font-bold text-muted/80">0{i + 1}</span>
                </div>
                <h3 className="mt-6 text-h3 font-bold text-navy-900">
                  {t(`home.problem.${k}.title`)}
                </h3>
                <p className="mt-2.5 text-body leading-relaxed text-muted">
                  {t(`home.problem.${k}.body`)}
                </p>
              </article>
            )
          })}
        </RevealGroup>
      </div>
    </section>
  )
}

function How() {
  const { t } = useTranslation('public')
  return (
    <section className="relative overflow-hidden border-y border-line bg-gradient-to-b from-canvas to-subtle/60">
      <div className="mx-auto w-full max-w-[90rem] px-5 py-16 md:py-24 lg:px-8">
        <div className="grid items-center gap-12 xl:grid-cols-[minmax(16rem,19rem)_1fr] xl:gap-12">
          <div>
            <p className="text-eyebrow">{t('home.how.eyebrow')}</p>
            <h2 className="mt-3 text-h1 tracking-tight text-navy-900">{t('home.how.title')}</h2>
            <p className="mt-4 text-body-lg leading-relaxed text-muted">{t('home.how.intro')}</p>
          </div>
          <div className="min-w-0">
            <VaultFlowDiagram />
          </div>
        </div>

        <RevealGroup as="ol" className="relative mt-16 grid gap-6 md:grid-cols-4 md:gap-5">
          {/* Continuous desktop timeline connector */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-12 right-[12%] left-[12%] hidden h-0.5 bg-gradient-to-r from-teal-600/25 via-teal-600/60 to-navy-900/30 md:block"
          />

          {steps.map(({ id, icon: Icon }, i) => (
            <li
              key={id}
              data-item
              className="group relative flex h-full flex-col rounded-2xl border border-line bg-surface p-6 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-teal-600/35 hover:shadow-raised"
            >
              <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-4">
                <span className="relative z-10 grid size-12 shrink-0 place-items-center rounded-xl bg-navy-900 text-white shadow-card ring-4 ring-surface transition-colors group-hover:bg-teal-700">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="font-mono text-caption font-bold tracking-wider text-teal-700 uppercase">
                  Step 0{i + 1}
                </span>
              </div>
              <h3 className="mt-4 text-h3 font-bold text-navy-900">{t(`steps.${id}.title`)}</h3>
              <p className="mt-2 text-body leading-relaxed text-muted">{t(`steps.${id}.body`)}</p>
            </li>
          ))}
        </RevealGroup>
      </div>
    </section>
  )
}

function Features() {
  const { t } = useTranslation('public')
  const [featured, ...rest] = featureList
  const FeaturedIcon = featured.icon

  return (
    <section className="relative bg-surface">
      <div className="container-page section-y grid gap-12 lg:grid-cols-[0.95fr_1.55fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p className="text-eyebrow">{t('home.features.eyebrow')}</p>
          <h2 className="mt-3 text-h1 tracking-tight text-navy-900">
            {t('home.features.title')}
          </h2>
          <p className="mt-3 text-body-lg leading-relaxed text-muted">{t('home.features.intro')}</p>
          <Button
            asChild
            variant="secondary"
            className="mt-7 rounded-full border-line-strong px-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5"
          >
            <Link to="/features">
              {t('nav.features')} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <RevealGroup className="grid gap-4 sm:grid-cols-2">
          {/* Primary Featured Card */}
          <article
            data-item
            className="group relative overflow-hidden rounded-2xl border border-teal-600/25 bg-gradient-to-br from-teal-50/90 via-surface to-canvas p-7 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-raised sm:col-span-2"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -right-12 size-44 rounded-full bg-teal-200/35 blur-2xl"
            />
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal-700 text-white shadow-xs">
                <FeaturedIcon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-h3 font-bold text-navy-900">
                  {t(`features.${featured.id}.title`)}
                </h3>
                <p className="mt-2 max-w-2xl text-body leading-relaxed text-body">
                  {t(`features.${featured.id}.body`)}
                </p>
              </div>
            </div>
          </article>

          {/* Remaining 5 Feature Cards */}
          {rest.map(({ id, icon: Icon }) => (
            <article
              key={id}
              data-item
              className="group flex h-full flex-col rounded-2xl border border-line bg-canvas/50 p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-600/30 hover:bg-surface hover:shadow-raised"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface text-teal-700 shadow-xs ring-1 ring-line transition-colors group-hover:bg-teal-50 group-hover:ring-teal-600/25">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-h4 font-bold text-navy-900">
                {t(`features.${id}.title`)}
              </h3>
              <p className="mt-1.5 text-body text-small leading-relaxed text-muted">
                {t(`features.${id}.body`)}
              </p>
            </article>
          ))}
        </RevealGroup>
      </div>
    </section>
  )
}

function SecurityBand() {
  const { t } = useTranslation('public')
  const pillars = [
    { icon: Lock, label: 'Encrypted & Private' },
    { icon: Clock, label: 'Time-Limited Access' },
    { icon: ShieldCheck, label: 'Instant Revocation' },
    { icon: Eye, label: 'Full Access Log' },
  ]

  return (
    <section className="relative overflow-hidden bg-navy-900 text-white">
      <div aria-hidden="true" className="mv-grid-bg-dark pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-teal-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-12 size-80 rounded-full bg-teal-400/10 blur-3xl"
      />

      <div className="container-page section-y relative grid gap-12 lg:grid-cols-[1.15fr_1fr] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-caption font-bold tracking-wider text-teal-200 uppercase">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            {t('home.security.eyebrow')}
          </p>
          <h2 className="mt-4 max-w-2xl text-h1 tracking-tight !text-white">
            {t('home.security.title')}
          </h2>
          <p className="mt-4 max-w-xl text-body-lg leading-relaxed !text-white/80">
            {t('home.security.body')}
          </p>
          <div className="mt-8">
            <Button
              asChild
              size="lg"
              className="rounded-full bg-teal-500 px-6 text-navy-950 shadow-raised transition-all duration-200 hover:-translate-y-0.5 hover:bg-teal-200"
            >
              <Link to="/security">
                {t('home.security.learn')} <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        {/* Abstract Security Pillars Visual */}
        <div
          aria-hidden="true"
          className="grid grid-cols-2 gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm"
        >
          {pillars.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex flex-col gap-3 rounded-xl border border-white/10 bg-navy-950/60 p-4"
            >
              <span className="grid size-10 place-items-center rounded-lg bg-teal-500/15 text-teal-200 ring-1 ring-teal-400/25">
                <Icon className="size-5" />
              </span>
              <p className="text-small font-semibold text-white">{label}</p>
            </div>
          ))}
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
