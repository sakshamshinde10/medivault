import { useState } from 'react'
import { Pill } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { PatientPickerDialog } from '@/features/doctor/components/PatientPickerDialog'
import { useGetPrescriptionsQuery } from '@/features/prescriptions/prescriptionsApi'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const FILTERS = ['all', 'draft', 'finalised', 'signed', 'cancelled', 'superseded']

export default function PrescriptionsPage() {
  const { t, i18n } = useTranslation('clinic')
  const navigate = useNavigate()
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
                    <span className="min-w-0 flex-1">
                      <span className="block text-body font-semibold text-ink">
                        {r.number} · {r.patientName}
                      </span>
                      <span className="block truncate text-small text-muted">
                        {r.diagnosis || t('prescriptions.noDiagnosis')} ·{' '}
                        {t('prescriptions.medicineCount', { count: r.medicines.length })} ·{' '}
                        {formatDate(r.signedAt ?? r.createdAt, i18n.language)}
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
      <PatientPickerDialog
        open={picker}
        onOpenChange={setPicker}
        title={t('prescriptions.new')}
        onPick={(id) => navigate(`/doctor/prescriptions/new?share=${id}`)}
      />
    </div>
  )
}
