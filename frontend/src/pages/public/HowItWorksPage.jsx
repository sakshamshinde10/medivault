import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { RevealGroup } from '@/components/public/RevealGroup'
import { VaultFlowDiagram } from '@/components/public/VaultFlowDiagram'
import { steps } from '@/features/public/content'
import { revealTextBlocks } from '@/lib/animations/textAnimations'
import { useGsapContext } from '@/lib/animations/useGsapContext'

export default function HowItWorksPage() {
  const { t } = useTranslation('public')
  const introRef = useRef(null)
  useGsapContext(introRef, () => revealTextBlocks(introRef.current), [])

  return (
    <>
      <section ref={introRef} className="overflow-x-clip border-b border-line bg-surface">
        <div className="mx-auto grid w-full max-w-[90rem] items-center gap-12 px-5 py-16 md:py-20 lg:px-8 xl:grid-cols-[minmax(16rem,19rem)_1fr] xl:gap-12">
          <div>
            <p data-reveal className="text-eyebrow">
              {t('nav.how')}
            </p>
            <h1 data-reveal className="mt-3 text-h1 tracking-tight text-navy-900">
              {t('pages.how.title')}
            </h1>
            <p data-reveal className="mt-4 text-body-lg leading-relaxed text-muted">
              {t('pages.how.intro')}
            </p>
          </div>
          <div data-reveal className="min-w-0">
            <VaultFlowDiagram />
          </div>
        </div>
      </section>

      <section className="container-page section-y">
        <RevealGroup as="ol" className="space-y-0">
          {steps.map(({ id, icon: Icon }, i) => (
            <li
              key={id}
              data-item
              className="grid gap-4 border-b border-line py-10 first:pt-0 last:border-b-0 md:grid-cols-[8rem_1fr] md:gap-10"
            >
              <div className="flex items-center gap-3 md:block">
                <p className="text-figure text-h1 !text-line-strong">0{i + 1}</p>
                <span className="grid size-10 place-items-center rounded-full bg-navy-900 text-white md:mt-3">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
              </div>
              <div className="max-w-2xl">
                <h2 className="text-h2">{t(`steps.${id}.title`)}</h2>
                <p className="mt-2 text-body-lg text-ink">{t(`steps.${id}.body`)}</p>
                <p className="mt-3 text-body text-muted">{t(`steps.${id}.detail`)}</p>
              </div>
            </li>
          ))}
        </RevealGroup>
      </section>
      <CtaBand />
    </>
  )
}
