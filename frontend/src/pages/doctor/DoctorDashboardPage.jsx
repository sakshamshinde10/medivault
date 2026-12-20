import { useRef, useState } from 'react'
import {
  CalendarClock,
  FileSignature,
  FlaskConical,
  History,
  KeyRound,
  Pill,
  Stethoscope,
  UserCheck,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PageHeader } from '@/components/clinic/PageHeader'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PatientPickerDialog } from '@/features/doctor/components/PatientPickerDialog'
import { VerificationBadge } from '@/features/doctor/components/VerificationBadge'
import { RedeemForm } from '@/features/doctor/components/RedeemForm'
import { ActivityList } from '@/features/doctor/components/ActivityList'
import { useGetDoctorDashboardQuery } from '@/features/doctor/doctorApi'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { formatDate } from '@/lib/date/format'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { gsap, motion } from '@/lib/animations/gsapConfig'

const STATS = [
  { key: 'activeShares', icon: KeyRound, to: '/doctor/patients' },
  { key: 'todaysConsultations', icon: Stethoscope, to: '/doctor/consultations' },
  { key: 'patientsAccessed', icon: UserCheck, to: '/doctor/audit' },
  { key: 'pendingDraftPrescriptions', icon: Pill, to: '/doctor/prescriptions?status=draft' },
  { key: 'upcomingFollowUps', icon: CalendarClock, to: '/doctor/follow-ups' },
  { key: 'openLabOrders', icon: FlaskConical, to: '/doctor/lab-orders' },
]

const focusOpenForm = () => {
  const input = document.getElementById('redeem-code')
  input?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  input?.focus({ preventScroll: true })
}

export default function DoctorDashboardPage() {
  const { t, i18n } = useTranslation('clinic')
  const navigate = useNavigate()
  const scope = useRef(null)
  const [picker, setPicker] = useState(null)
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

  const actions = [
    { key: 'open', icon: KeyRound, run: focusOpenForm },
    {
      key: 'consult',
      icon: Stethoscope,
      run: () =>
        setPicker({
          title: t('dashboard.actions.consult'),
          go: (id) => navigate(`/doctor/shares/${id}/consultations/new`),
        }),
    },
    {
      key: 'prescribe',
      icon: Pill,
      run: () =>
        setPicker({
          title: t('dashboard.actions.prescribe'),
          go: (id) => navigate(`/doctor/prescriptions/new?share=${id}`),
        }),
    },
    {
      key: 'labOrder',
      icon: FlaskConical,
      run: () =>
        setPicker({
          title: t('dashboard.actions.labOrder'),
          go: (id) => navigate(`/doctor/lab-orders?new=${id}`),
        }),
    },
    { key: 'history', icon: History, run: () => navigate('/doctor/consultations') },
  ]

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

  return (
    <div ref={scope}>
      <PageHeader
        title={
          isLoading
            ? t('dashboard.welcomeBare')
            : t('dashboard.welcome', { name: data.doctor.name })
        }
        subtitle={t('dashboard.subtitle')}
        actions={data && <VerificationBadge verification={data.doctor.verification} />}
      />

      <div className="mt-6 max-w-3xl">
        <RedeemForm />
      </div>

      <section aria-labelledby="quick-actions" className="mt-8">
        <h2 id="quick-actions" className="text-eyebrow text-muted">
          {t('dashboard.quickActions')}
        </h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {actions.map(({ key, icon: Icon, run }) => (
            <Button
              key={key}
              variant="secondary"
              className="h-auto min-h-10 justify-start py-2 text-left whitespace-normal"
              onClick={run}
            >
              <Icon aria-hidden="true" />
              {t(`dashboard.actions.${key}`)}
            </Button>
          ))}
        </div>
      </section>

      <section aria-labelledby="today-heading" className="mt-8">
        <h2 id="today-heading" className="sr-only">
          {t('dashboard.today')}
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {STATS.map(({ key, icon: Icon, to }) => (
            <Link
              key={key}
              to={to}
              data-stat
              className="rounded-xl border border-line bg-surface p-4 shadow-card transition-colors hover:border-teal-600 md:p-5"
            >
              <Icon className="size-4 text-teal-700" aria-hidden="true" />
              {isLoading ? (
                <Skeleton className="mt-2 h-9 w-12" />
              ) : (
                <p className="mt-2 text-figure text-ink">{data.counts[key]}</p>
              )}
              <p className="text-small text-muted">{t(`dashboard.stats.${key}`)}</p>
              {key === 'upcomingFollowUps' && data?.counts.overdueFollowUps > 0 && (
                <p className="mt-1 text-caption font-semibold text-warning-fg">
                  {t('dashboard.overdue', { count: data.counts.overdueFollowUps })}
                </p>
              )}
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardContent>
            <h2 className="text-h4">{t('dashboard.todaysConsultations')}</h2>
            {isLoading ? (
              <Skeleton className="mt-3 h-16 w-full" />
            ) : data.todaysConsultations.length === 0 ? (
              <p className="mt-3 text-body text-muted">{t('dashboard.noConsultations')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {data.todaysConsultations.map((c) => (
                  <li key={c.id}>
                    <Link
                      to={`/doctor/consultations/${c.id}`}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2.5 hover:text-teal-700"
                    >
                      <span className="text-body font-semibold">{c.patientName}</span>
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
            <h2 className="text-h4">{t('dashboard.upcomingFollowUps')}</h2>
            {isLoading ? (
              <Skeleton className="mt-3 h-16 w-full" />
            ) : data.upcomingFollowUps.length === 0 ? (
              <p className="mt-3 text-body text-muted">{t('dashboard.noFollowUps')}</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {data.upcomingFollowUps.map((f) => (
                  <li key={f.id} className="py-2.5">
                    <p className="text-body font-semibold">{f.patientName}</p>
                    <p className="text-small text-muted">
                      {formatDate(f.dueDate, i18n.language)} · {f.reason}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-h4">{t('dashboard.recentActivity')}</h2>
              <Link
                to="/doctor/audit"
                className="text-small font-semibold text-teal-700 hover:underline"
              >
                {t('dashboard.viewAll')}
              </Link>
            </div>
            {isLoading ? (
              <Skeleton className="mt-3 h-24 w-full" />
            ) : (
              <ActivityList items={data.recentActivity} />
            )}
          </CardContent>
        </Card>
      </div>

      <p className="mt-6 flex items-center gap-2 text-caption text-muted">
        <FileSignature className="size-3.5" aria-hidden="true" />
        {t('dashboard.footnote')}
      </p>

      <PatientPickerDialog
        open={Boolean(picker)}
        onOpenChange={(o) => !o && setPicker(null)}
        title={picker?.title}
        onPick={(id) => picker?.go(id)}
      />
    </div>
  )
}
