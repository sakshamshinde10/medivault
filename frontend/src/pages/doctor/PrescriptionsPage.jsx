import { useState } from 'react'
import { Pill } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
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
import { useGetPrescriptionsQuery } from '@/features/prescriptions/prescriptionsApi'
import { cn } from '@/lib/utils/cn'

const FILTERS = ['all', 'draft', 'finalised', 'signed', 'cancelled', 'superseded']

export default function PrescriptionsPage() {
  const { t } = useTranslation('clinic')
  const [params, setParams] = useSearchParams()
  const [picker, setPicker] = useState(false)
  const status = FILTERS.includes(params.get('status')) ? params.get('status') : 'all'
  const query = useGetPrescriptionsQuery(status === 'all' ? undefined : { status }, {
    refetchOnMountOrArgChange: true,
  })

  return (
    <div>
      <PageHeader
        title={t('prescriptions.title')}
        subtitle={t('prescriptions.subtitle')}
        actions={
          <Button onClick={() => setPicker(true)}>
            <Pill aria-hidden="true" />
            {t('prescriptions.new')}
          </Button>
        }
      />
      <div
        role="group"
        aria-label={t('prescriptions.filter')}
        className="mt-5 flex flex-wrap gap-2"
      >
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={status === f}
            onClick={() => setParams(f === 'all' ? {} : { status: f }, { replace: true })}
            className={cn(
              'min-h-11 rounded-full border px-4 text-small font-semibold md:min-h-9',
              status === f
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-line bg-surface text-body hover:bg-subtle',
            )}
          >
            {f === 'all' ? t('filters.all') : t(`status.${f}`)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <QueryBoundary
          query={query}
          empty={
            <EmptyState
              icon={Pill}
              title={t('prescriptions.emptyTitle')}
              description={t('prescriptions.emptyBody')}
            />
          }
        >
          {(items) => (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {items.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/doctor/prescriptions/${r.id}`}
                    className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle"
                  >
                    <span className="min-w-0 flex-1 space-y-1.5">
                      <span className="flex flex-wrap items-center gap-2 text-body font-bold text-navy-900">
                        <span className="font-mono text-small font-semibold text-teal-800">
                          {r.number}
                        </span>
                        <span>{r.patientName}</span>
                        {r.patientCode && (
                          <span className="rounded border border-navy-900/15 bg-navy-900/5 px-1.5 py-0.5 font-mono text-caption font-semibold text-navy-900">
                            {r.patientCode}
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <MedicalDateBadge
                          label={r.signedAt ? 'Issued' : 'Created'}
                          date={r.signedAt ?? r.createdAt}
                        />
                        {r.diagnosis ? (
                          <PrimaryDiagnosisBadge diagnosis={r.diagnosis} label="Dx" />
                        ) : (
                          <span className="text-small text-muted">
                            {t('prescriptions.noDiagnosis')}
                          </span>
                        )}
                        <span className="text-small text-muted">
                          {t('prescriptions.medicineCount', { count: r.medicines.length })}
                          {r.laboratoryTests?.length > 0
                            ? ` · ${r.laboratoryTests.length} lab test(s)`
                            : ''}
                        </span>
                      </span>
                    </span>
                    <ClinicStatusBadge status={r.status} />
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
            <DialogTitle>{t('prescriptions.new')}</DialogTitle>
          </DialogHeader>
          <PatientLookupCard compact />
        </DialogContent>
      </Dialog>
    </div>
  )
}
