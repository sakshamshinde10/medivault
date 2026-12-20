import { useState } from 'react'
import { Stethoscope } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { PatientPickerDialog } from '@/features/doctor/components/PatientPickerDialog'
import { useGetConsultationsQuery } from '@/features/consultations/consultationsApi'
import { formatDate } from '@/lib/date/format'

export default function ConsultationsPage() {
  const { t, i18n } = useTranslation('clinic')
  const navigate = useNavigate()
  const [picker, setPicker] = useState(false)
  const query = useGetConsultationsQuery(undefined, { refetchOnMountOrArgChange: true })

  return (
    <div>
      <PageHeader
        title={t('consultations.title')}
        subtitle={t('consultations.subtitle')}
        actions={
          <Button onClick={() => setPicker(true)}>
            <Stethoscope aria-hidden="true" />
            {t('consultations.new')}
          </Button>
        }
      />
      <div className="mt-6">
        <QueryBoundary
          query={query}
          empty={
            <EmptyState
              icon={Stethoscope}
              title={t('consultations.emptyTitle')}
              description={t('consultations.emptyBody')}
            />
          }
        >
          {(items) => (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {items.map((c) => (
                <li key={c.id}>
                  <Link
                    to={`/doctor/consultations/${c.id}`}
                    className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-ink">
                        {c.patientName}
                      </span>
                      <span className="block truncate text-small text-muted">
                        {formatDate(c.visitDate, i18n.language)} ·{' '}
                        {c.complaint || t('consultations.noComplaint')}
                      </span>
                    </span>
                    {c.amendments?.length > 0 && (
                      <span className="text-caption text-muted">
                        {t('consultations.amendedCount', { count: c.amendments.length })}
                      </span>
                    )}
                    <ClinicStatusBadge status={c.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </QueryBoundary>
      </div>
      <PatientPickerDialog
        open={picker}
        onOpenChange={setPicker}
        title={t('consultations.new')}
        onPick={(id) => navigate(`/doctor/shares/${id}/consultations/new`)}
      />
    </div>
  )
}
