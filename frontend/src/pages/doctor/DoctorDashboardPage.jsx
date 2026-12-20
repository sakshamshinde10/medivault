import { useRef } from 'react'
import { ArrowRight, Pill, Stethoscope, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PageHeader } from '@/components/clinic/PageHeader'
import { ErrorState } from '@/components/feedback/ErrorState'
import {
  MedicalDateBadge,
  PrimaryDiagnosisBadge,
} from '@/components/medical/MedicalHighlights'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PatientLookupCard } from '@/features/doctor/components/PatientLookupCard'
import { RedeemForm } from '@/features/doctor/components/RedeemForm'
import { VerificationBadge } from '@/features/doctor/components/VerificationBadge'
import { useGetDoctorDashboardQuery } from '@/features/doctor/doctorApi'
import { gsap, motion } from '@/lib/animations/gsapConfig'
import { useGsapContext } from '@/lib/animations/useGsapContext'

export default function DoctorDashboardPage() {
  const { t } = useTranslation('clinic')
  const scope = useRef(null)
  const { data, isLoading, isError, error, refetch } = useGetDoctorDashboardQuery(undefined, {
    refetchOnMountOrArgChange: true,
  })

  useGsapContext(scope, () => {
    gsap.from('[data-stat]', {
      y: motion.distance / 2,
      opacity: 0,
      stagger: 0.05,
      duration: motion.duration.base,
      clearProps: 'all',
    })
  }, [Boolean(data)])

  if (isError) {
    return (
      <div className="space-y-4">
        <ApiErrorNotice error={error} />
        <div className="rounded-xl border border-line bg-surface">
          <ErrorState onRetry={refetch} />
        </div>
      </div>
    )
  }

  const regText = [data?.doctor?.specialty, data?.doctor?.clinicName, data?.doctor?.registrationNumber]
    .filter(Boolean)
    .join(' · ')

  return (
    <div ref={scope} className="space-y-8">
      <PageHeader
        title={
          isLoading
            ? t('dashboard.welcomeBare')
            : t('dashboard.welcome', { name: data.doctor.name })
        }
        subtitle={regText || t('dashboard.subtitle')}
        actions={data && <VerificationBadge verification={data.doctor.verification} />}
      />

      {/* Primary Action: Access Patient Records */}
      <div className="grid gap-6 lg:grid-cols-2">
        <RedeemForm />
        <PatientLookupCard />
      </div>

      {/* Focused Summary Counters (no bloat) */}
      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/doctor/consultations"
          data-stat
          className="flex items-center justify-between rounded-xl border border-line bg-surface p-5 shadow-card transition-colors hover:border-teal-600"
        >
          <div>
            <p className="text-small font-semibold text-muted">Total Consultations</p>
            {isLoading ? (
              <Skeleton className="mt-2 h-8 w-16" />
            ) : (
              <p className="mt-1 text-figure text-3xl font-bold text-ink">
                {data.counts.totalConsultations ?? data.counts.todaysConsultations ?? 0}
              </p>
            )}
          </div>
          <span className="grid size-11 place-items-center rounded-lg bg-teal-50 text-teal-700">
            <Stethoscope className="size-5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          to="/doctor/prescriptions"
          data-stat
          className="flex items-center justify-between rounded-xl border border-line bg-surface p-5 shadow-card transition-colors hover:border-teal-600"
        >
          <div>
            <p className="text-small font-semibold text-muted">Prescriptions Issued</p>
            {isLoading ? (
              <Skeleton className="mt-2 h-8 w-16" />
            ) : (
              <p className="mt-1 text-figure text-3xl font-bold text-ink">
                {data.counts.totalPrescriptionsIssued ?? 0}
              </p>
            )}
          </div>
          <span className="grid size-11 place-items-center rounded-lg bg-navy-900/5 text-navy-900">
            <Pill className="size-5" aria-hidden="true" />
          </span>
        </Link>
      </section>

      {/* Recent Consultations & Recently Accessed Patients */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-h4">Recent Consultations</h2>
              <Link
                to="/doctor/consultations"
                className="inline-flex items-center gap-1 text-small font-semibold text-teal-700 hover:underline"
              >
                View all
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-20 w-full" />
            ) : (data.recentConsultations ?? []).length === 0 ? (
              <p className="mt-3 text-body text-muted">
                No consultations recorded yet. Look up a patient by ID or scan a QR code to begin.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {data.recentConsultations.map((c) => (
                  <li key={c.id}>
                    <Link
                      to={`/doctor/consultations/${c.id}`}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-3 hover:text-teal-700"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="truncate text-body font-bold text-navy-900">
                          {c.patientName}
                          {c.patientCode && (
                            <span className="ml-2 rounded border border-navy-900/15 bg-navy-900/5 px-1.5 py-0.5 font-mono text-caption font-semibold text-navy-900">
                              {c.patientCode}
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <MedicalDateBadge label="Visit" date={c.visitDate} />
                          {c.diagnosis ? (
                            <PrimaryDiagnosisBadge diagnosis={c.diagnosis} label="Dx" />
                          ) : c.complaint ? (
                            <span className="truncate text-small text-muted">{c.complaint}</span>
                          ) : null}
                        </div>
                      </div>
                      <ClinicStatusBadge status={c.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-h4">Recent Patients</h2>
              <Link
                to="/doctor/patients"
                className="inline-flex items-center gap-1 text-small font-semibold text-teal-700 hover:underline"
              >
                View all
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-20 w-full" />
            ) : (data.recentlyAccessedPatients ?? []).length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-body text-muted">
                <Users className="size-4 shrink-0" aria-hidden="true" />
                No patients accessed yet.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {data.recentlyAccessedPatients.map((p) => (
                  <li
                    key={p.patientId}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-body font-bold text-navy-900">
                        {p.patientName}
                        {p.patientCode && (
                          <span className="ml-2 rounded border border-navy-900/15 bg-navy-900/5 px-1.5 py-0.5 font-mono text-caption font-semibold text-navy-900">
                            {p.patientCode}
                          </span>
                        )}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-small text-muted">
                        {p.lastVisit ? (
                          <MedicalDateBadge label="Last visit" date={p.lastVisit} showRelative />
                        ) : (
                          <span>{p.consultationCount} consultations</span>
                        )}
                      </div>
                    </div>
                    {p.status !== 'consulted' ? (
                      <StatusBadge status={p.status} />
                    ) : (
                      <span className="text-caption font-semibold text-muted">Consulted</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
