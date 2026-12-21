import { CircleCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { DocumentScanAnimation } from './DocumentScanAnimation'

export function AuthShowcase() {
  const { t } = useTranslation('auth')
  return (
    <aside className="auth-showcase" aria-labelledby="auth-showcase-title">
      <div className="auth-showcase-content">
        <DocumentScanAnimation />
        <h2 id="auth-showcase-title" className="auth-showcase-title">
          {t('side.titleLead')}
          <br />
          {t('side.titleRest')}
        </h2>
        <p className="auth-showcase-description">{t('side.body')}</p>
        <ul className="mt-6 space-y-3 lg:mt-7">
          {['p1', 'p2', 'p3'].map((key) => (
            <li key={key} className="flex items-start gap-3 text-sm leading-snug text-slate-100">
              <CircleCheck className="mt-px size-4 shrink-0 text-teal-300" aria-hidden="true" />
              {t('side.' + key)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
