import { Pill, Stethoscope, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import { PatientLookupCard } from '@/features/doctor/components/PatientLookupCard'
import { RedeemForm } from '@/features/doctor/components/RedeemForm'
import { useGetPatientsQuery } from '@/features/doctor/doctorApi'
import { formatDate, formatDateTime } from '@/lib/date/format'

export default function DoctorPatientsPage() {
  const { t, i18n } = useTranslation('clinic')
  const query = useGetPatientsQuery(undefined, { refetchOnMountOrArgChange: true })
  const lang = i18n.language

  return (
    <div className="space-y-8">
      <PageHeader title={t('patients.title')} subtitle={t('patients.subtitle')} />

      <div className="grid gap-6 lg:grid-cols-2">
        <RedeemForm />
        <PatientLookupCard />
      </div>

      <section>
        <h2 className="text-h3">{t('patients.listTitle')}</h2>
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
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
                {patients.map((p) => {
                  const latest = p.shares[0]
                  return (
                    <li key={p.patientId} className="flex flex-wrap items-center gap-3 px-5 py-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-body font-semibold text-ink">{p.patientName}</p>
                        <p className="text-small text-muted">
                          {p.patientCode && <span className="font-mono">{p.patientCode} · </span>}
                          {p.status === 'active' && latest
                            ? t('patients.until', { date: formatDateTime(latest.expiresAt, lang) })
                            : p.status === 'consulted'
                              ? 'Direct consultation history'
                              : t(`patients.${p.status}Note`)}
                          {' · '}
                          {p.lastVisit
                            ? t('patients.lastVisit', { date: formatDate(p.lastVisit, lang) })
                            : t('patients.noVisits')}
                        </p>
                      </div>
                      {p.status !== 'consulted' && <StatusBadge status={p.status} />}
                      {p.patientCode && (
                        <div className="flex flex-wrap gap-2">
                          <Button asChild variant="secondary" size="sm">
                            <Link
                              to={`/doctor/consultations/new?patientCode=${encodeURIComponent(p.patientCode)}`}
                            >
                              <Stethoscope aria-hidden="true" />
                              New Consultation
                            </Link>
                          </Button>
                          <Button asChild variant="secondary" size="sm">
                            <Link
                              to={`/doctor/prescriptions/new?patientCode=${encodeURIComponent(p.patientCode)}`}
                            >
                              <Pill aria-hidden="true" />
                              New Prescription
                            </Link>
                          </Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </QueryBoundary>
        </div>
      </section>
    </div>
  )
}
