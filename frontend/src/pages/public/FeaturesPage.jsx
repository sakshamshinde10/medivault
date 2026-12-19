import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { PageIntro } from '@/components/public/PageIntro'
import { RevealGroup } from '@/components/public/RevealGroup'
import { featureList } from '@/features/public/content'

export default function FeaturesPage() {
  const { t } = useTranslation('public')
  return (
    <>
      <PageIntro
        eyebrow={t('nav.features')}
        title={t('pages.features.title')}
        intro={t('pages.features.intro')}
      />
      <section className="container-page section-y">
        <RevealGroup as="ul" className="grid gap-x-16 gap-y-12 md:grid-cols-2">
          {featureList.map(({ id, icon: Icon }) => (
            <li key={id} data-item className="border-t border-line-strong pt-6">
              <span className="grid size-11 place-items-center rounded-md bg-teal-50 text-teal-700">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-h3">{t(`features.${id}.title`)}</h2>
              <p className="mt-2 text-body text-muted">{t(`features.${id}.body`)}</p>
            </li>
          ))}
        </RevealGroup>
      </section>
      <CtaBand />
    </>
  )
}
