import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { PageIntro } from '@/components/public/PageIntro'
import { RevealGroup } from '@/components/public/RevealGroup'
import { steps } from '@/features/public/content'

export default function HowItWorksPage() {
  const { t } = useTranslation('public')
  return (
    <>
      <PageIntro eyebrow={t('nav.how')} title={t('pages.how.title')} intro={t('pages.how.intro')} />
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
