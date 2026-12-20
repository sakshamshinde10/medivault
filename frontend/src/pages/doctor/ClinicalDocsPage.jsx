import { useState } from 'react'
import { FileSignature } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { ClinicalDocDialog } from '@/features/clinicalDocs/ClinicalDocDialog'
import { useGetClinicalDocsQuery } from '@/features/clinicalDocs/clinicalDocsApi'
import { formatDate } from '@/lib/date/format'

export default function ClinicalDocsPage() {
  const { t, i18n } = useTranslation('clinic')
  const [open, setOpen] = useState(false)
  const query = useGetClinicalDocsQuery(undefined, { refetchOnMountOrArgChange: true })
  return (
    <div>
      <PageHeader
        title={t('documents.title')}
        subtitle={t('documents.subtitle')}
        actions={
          <Button onClick={() => setOpen(true)}>
            <FileSignature aria-hidden="true" />
            {t('documents.new')}
          </Button>
        }
      />
      <div className="mt-6">
        <QueryBoundary
          query={query}
          empty={
            <EmptyState
              icon={FileSignature}
              title={t('documents.emptyTitle')}
              description={t('documents.emptyBody')}
            />
          }
        >
          {(items) => (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {items.map((d) => (
                <li key={d.id}>
                  <Link
                    to={`/doctor/documents/${d.id}`}
                    className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-ink">{d.title}</span>
                      <span className="block truncate text-small text-muted">
                        {t(`documents.kinds.${d.kind}`)} · {d.patientName} ·{' '}
                        {formatDate(d.createdAt, i18n.language)}
                      </span>
                    </span>
                    <ClinicStatusBadge status={d.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </QueryBoundary>
      </div>
      <ClinicalDocDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}
