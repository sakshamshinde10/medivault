import { Ban } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { CtaBand } from '@/components/public/CtaBand'
import { PageIntro } from '@/components/public/PageIntro'
import { RevealGroup } from '@/components/public/RevealGroup'
import { principles } from '@/features/public/content'

export default function SecurityPage() {
  const { t } = useTranslation('public')
  return (
    <>
      <PageIntro
        eyebrow={t('nav.security')}
        title={t('pages.security.title')}
        intro={t('pages.security.intro')}
      />
      <section className="container-page section-y">
        <RevealGroup
          as="ul"
          className="grid gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-2 lg:grid-cols-3"
        >
          {principles.map(({ id, icon: Icon }) => (
            <li key={id} data-item className="bg-surface p-6 md:p-8">
              <Icon className="size-6 text-teal-700" aria-hidden="true" />
              <h2 className="mt-4 text-h4">{t(`securityPage.principles.${id}.title`)}</h2>
              <p className="mt-2 text-body text-muted">{t(`securityPage.principles.${id}.body`)}</p>
            </li>
          ))}
        </RevealGroup>
      </section>
      <section className="border-t border-line bg-surface">
        <div className="container-page section-y grid gap-8 !py-14 md:grid-cols-[1fr_1.5fr]">
          <h2 className="text-h2">{t('securityPage.limits.title')}</h2>
          <ul className="space-y-4">
            {['one', 'two', 'three'].map((k) => (
              <li key={k} className="flex items-start gap-3 text-body-lg text-ink">
                <Ban className="mt-1 size-4 shrink-0 text-conflict-fg" aria-hidden="true" />
                {t(`securityPage.limits.${k}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <CtaBand />
    </>
  )
}
