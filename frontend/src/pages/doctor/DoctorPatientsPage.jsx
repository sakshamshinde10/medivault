import { Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { RedeemForm } from '@/features/doctor/components/RedeemForm'
import { useGetPatientsQuery } from '@/features/doctor/doctorApi'
import { formatDate, formatDateTime } from '@/lib/date/format'

export default function DoctorPatientsPage() {
  const { t, i18n } = useTranslation('clinic')
  const query = useGetPatientsQuery(undefined, { refetchOnMountOrArgChange: true })
  const lang = i18n.language

  return (
    <div>
      <PageHeader title={t('patients.title')} subtitle={t('patients.subtitle')} />
      <div className="mt-6 max-w-3xl">
        <RedeemForm />
      </div>

      <h2 className="mt-10 text-h3">{t('patients.listTitle')}</h2>
      <div className="mt-3">
        <QueryBoundary
          query={query}
          empty={
            <EmptyState
              icon={Users}
              title={t('patients.emptyTitle')}
              description={t('patients.emptyBody')}
            />
          }
        >
          {(patients) => (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {patients.map((p) => {
                const latest = p.shares[0]
                return (
                  <li key={p.patientId} className="flex flex-wrap items-center gap-3 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-semibold text-ink">{p.patientName}</p>
                      <p className="text-small text-muted">
                        {p.status === 'active' && latest
                          ? t('patients.until', { date: formatDateTime(latest.expiresAt, lang) })
                          : t(`patients.${p.status}Note`)}
                        {' · '}
                        {p.lastVisit
                          ? t('patients.lastVisit', { date: formatDate(p.lastVisit, lang) })
                          : t('patients.noVisits')}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                    {p.activeShareId && (
                      <p className="max-w-56 text-small text-muted">{t('patients.rescan')}</p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </QueryBoundary>
      </div>
    </div>
  )
}
