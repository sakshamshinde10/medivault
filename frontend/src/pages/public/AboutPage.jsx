import { Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { PageIntro } from '@/components/public/PageIntro'
import { RevealGroup } from '@/components/public/RevealGroup'

export default function AboutPage() {
  const { t } = useTranslation('public')
  return (
    <>
      <PageIntro
        eyebrow={t('nav.about')}
        title={t('pages.about.title')}
        intro={t('pages.about.intro')}
      />
      <section className="container-page section-y grid gap-10 md:grid-cols-[1fr_1.6fr] md:gap-16">
        <h2 className="text-h2">{t('about.mission.title')}</h2>
        <p className="text-body text-body-lg">{t('about.mission.body')}</p>
      </section>
      <section className="border-y border-line bg-surface">
        <div className="container-page section-y">
          <h2 className="text-h2">{t('about.approach.title')}</h2>
          <RevealGroup className="mt-10 grid divide-y divide-line border-t border-line md:grid-cols-3 md:divide-x md:divide-y-0">
            {['careful', 'accessible', 'private'].map((k) => (
              <div key={k} data-item className="py-6 md:px-8 md:first:pl-0 md:last:pr-0">
                <h3 className="text-h4">{t(`about.approach.${k}.title`)}</h3>
                <p className="mt-2 text-body text-muted">{t(`about.approach.${k}.body`)}</p>
              </div>
            ))}
          </RevealGroup>
        </div>
      </section>
      <section className="container-page section-y !py-14">
        <div className="flex gap-4 rounded-lg border border-info-line bg-info-bg p-6">
          <Info className="mt-1 size-5 shrink-0 text-info-fg" aria-hidden="true" />
          <div>
            <h2 className="text-h4">{t('about.demo.title')}</h2>
            <p className="mt-1 text-body">{t('about.demo.body')}</p>
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  )
}
