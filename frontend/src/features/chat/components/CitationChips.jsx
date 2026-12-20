import { FileText, IdCard } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/lib/date/format'

/** Every patient-specific answer names the records it came from. Each chip opens the source. */
export function CitationChips({ citations }) {
  const { t, i18n } = useTranslation('assistant')
  if (!citations?.length) return null
  return (
    <div className="mt-3">
      <p className="text-caption font-semibold text-muted">{t('citations.label')}</p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {citations.map((c) => {
          const passport = c.kind === 'passport'
          const Icon = passport ? IdCard : FileText
          const refParts = []
          if (c.date) refParts.push(formatDate(c.date, i18n.language))
          if (c.page != null) refParts.push(`p. ${c.page}`)
          else if (c.lineRange) refParts.push(c.lineRange)
          return (
            <li key={`${c.kind}-${c.documentId ?? c.title ?? 'passport'}`}>
              <Link
                to={passport ? '/app/profile' : `/app/documents/${c.documentId}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 text-small font-semibold text-ink transition-colors hover:border-teal-600 hover:bg-teal-50 md:min-h-9"
              >
                <Icon className="size-3.5 text-teal-700" aria-hidden="true" />
                {passport
                  ? t('citations.passport')
                  : [c.title, ...refParts].filter(Boolean).join(' · ')}
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
