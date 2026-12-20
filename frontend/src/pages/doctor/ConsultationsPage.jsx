import { useState } from 'react'
import { Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import {
  MedicalDateBadge,
  PrimaryDiagnosisBadge,
} from '@/components/medical/MedicalHighlights'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PatientLookupCard } from '@/features/doctor/components/PatientLookupCard'
import { useGetConsultationsQuery } from '@/features/consultations/consultationsApi'

export default function ConsultationsPage() {
  const { t } = useTranslation('clinic')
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
                    <span className="min-w-0 flex-1 space-y-1.5">
                      <span className="flex flex-wrap items-center gap-2 text-body font-bold text-navy-900">
                        <span>{c.patientName}</span>
                        {c.patientCode && (
                          <span className="rounded border border-navy-900/15 bg-navy-900/5 px-1.5 py-0.5 font-mono text-caption font-semibold text-navy-900">
                            {c.patientCode}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <MedicalDateBadge label="Visit" date={c.visitDate} />
                        {c.diagnosis ? (
                          <PrimaryDiagnosisBadge diagnosis={c.diagnosis} label="Dx" />
                        ) : (
                          <span className="truncate text-small text-muted">
                            {c.complaint || t('consultations.noComplaint')}
                          </span>
                        )}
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
      <Dialog open={picker} onOpenChange={setPicker}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('consultations.new')}</DialogTitle>
          </DialogHeader>
          <PatientLookupCard compact />
        </DialogContent>
      </Dialog>
    </div>
  )
}
