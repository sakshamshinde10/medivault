import { useState } from 'react'
import {
  AlertTriangle,
  Lock,
  CalendarPlus,
  Eye,
  FlaskConical,
  Pill,
  Stethoscope,
} from 'lucide-react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/feedback/ErrorState'
import { PatientIdentityHeader } from '@/components/medical/MedicalHighlights'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs } from '@/components/ui/tabs'
import { DocumentViewer } from '@/features/doctor/components/DocumentViewer'
import { PatientOverview } from '@/features/doctor/components/PatientOverview'
import { PatientRecords } from '@/features/doctor/components/PatientRecords'
import { Unavailable } from '@/features/doctor/components/Unavailable'
import { accessOutcome } from '@/features/doctor/accessOutcome'
import { useGetDoctorShareQuery, useGetOverviewQuery } from '@/features/doctor/doctorApi'
import { FollowUpDialog } from '@/features/followUps/FollowUpDialog'
import { ProtectedSurface } from '@/features/viewing/components/ProtectedSurface'
import { Watermark } from '@/features/viewing/components/Watermark'
import { useViewing } from '@/features/viewing/useViewingSession'
import { selectUser } from '@/features/auth/authSlice'
import { useSelector } from 'react-redux'
import { formatDate, formatDateTime, formatMonthYear } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

/**
 * The only way to read a patient's shared records: the locked viewer for one active viewing
 * session. Without a matching session (closed, expired, revoked, old URL, back button) it sends
 * the doctor back to the scanner; the server refuses the data anyway.
 */
export default function DoctorSharePage() {
  const { sessionId } = useParams()
  const { session } = useViewing()
  if (!session || session.id !== sessionId) return <Navigate to="/doctor" replace />
  return <Viewer shareId={session.shareId} />
}

function Viewer({ shareId }) {
  const doctor = useSelector(selectUser)
  const { t, i18n } = useTranslation('clinic')
  const { t: td } = useTranslation('doctor')
  const [params, setParams] = useSearchParams()
  const [followUp, setFollowUp] = useState(false)
  const lang = i18n.language

  // Opening the record is logged once. Revocation is noticed by polling the overview instead.
  const share = useGetDoctorShareQuery(shareId, { refetchOnMountOrArgChange: true })
  const overview = useGetOverviewQuery(shareId, { pollingInterval: 15000 })

  if (share.isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  const blocked = accessOutcome(share.error) ?? accessOutcome(overview.error)
  if (blocked) {
    return (
      <Unavailable
        outcome={blocked}
        extra={
          <Button asChild variant="secondary">
            <Link to="/doctor/prescriptions">{t('access.myPrescriptions')}</Link>
          </Button>
        }
      />
    )
  }
  if (share.error) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <ErrorState onRetry={share.refetch} />
      </div>
    )
  }
  const data = share.data
  const tab = params.get('tab') ?? 'overview'
  const selected = params.get('doc') ?? data.documents[0]?.id
  const setTab = (id) => setParams({ tab: id }, { replace: true })

  const tabs = [
    { id: 'overview', label: t('share.tabs.overview') },
    { id: 'documents', label: t('share.tabs.documents', { count: data.documents.length }) },
    { id: 'records', label: t('share.tabs.records') },
  ]

  return (
    <ProtectedSurface>
      <Watermark doctorName={doctor?.name ?? ''} patientName={data.patientName} />
      <p
        role="status"
        className="flex items-start gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-body font-semibold text-teal-900"
      >
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('viewer.banner', { name: data.patientName })}
      </p>

      <p className="mt-2 text-caption text-muted">{t('viewer.protectNote')}</p>

      <div className="mt-5">
        <PatientIdentityHeader
          variant="dark"
          name={data.patientName}
          patientCode={overview.data?.share?.patientCode ?? overview.data?.patient?.patientCode}
          age={overview.data?.patient?.age}
          gender={overview.data?.patient?.gender}
          bloodGroup={overview.data?.patient?.bloodGroup}
          dateLabel="Access expires"
          date={data.expiresAt}
          allergies={overview.data?.allergies}
          currentMedications={overview.data?.medications}
          actions={
            <div className="flex flex-wrap gap-2">
              <Badge tone="info">
                <Eye aria-hidden="true" />
                {td('share.readOnly')}
              </Badge>
              <StatusBadge status="active" />
            </div>
          }
        />
        <p className="mt-2 text-small text-muted">
          {data.purpose ? t('share.purpose', { purpose: data.purpose }) : t('share.noPurpose')}
          {' · '}
          {t('share.until', { date: formatDateTime(data.expiresAt, lang) })}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild>
          <Link to={`/doctor/shares/${shareId}/consultations/new`}>
            <Stethoscope aria-hidden="true" />
            {t('share.startConsultation')}
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to={`/doctor/prescriptions/new?share=${shareId}`}>
            <Pill aria-hidden="true" />
            {t('share.prescribe')}
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to={`/doctor/lab-orders?new=${shareId}`}>
            <FlaskConical aria-hidden="true" />
            {t('share.labOrder')}
          </Link>
        </Button>
        <Button variant="secondary" onClick={() => setFollowUp(true)}>
          <CalendarPlus aria-hidden="true" />
          {t('share.followUp')}
        </Button>
      </div>

      {data.flags && (data.flags.conflicts.length > 0 || data.flags.gaps.length > 0) && (
        <section
          aria-labelledby="flags-heading"
          className="mt-6 rounded-xl border border-warning-line bg-warning-bg p-5"
        >
          <h2 id="flags-heading" className="flex items-center gap-2 text-h4 text-warning-fg">
            <AlertTriangle className="size-4" aria-hidden="true" />
            {td('share.flagsTitle')}
          </h2>
          <ul className="mt-3 space-y-2 text-body">
            {data.flags.conflicts.map((c) => (
              <li key={c.id}>
                <strong>{td('share.conflict', { subject: c.subject })}</strong>{' '}
                {c.sides.map((s) => `${s.value} (${formatDate(s.date, lang)})`).join(' / ')}
              </li>
            ))}
            {data.flags.gaps.length > 0 && (
              <li>
                {td('share.gaps', {
                  months: data.flags.gaps.map((m) => formatMonthYear(`${m}-15`, lang)).join(', '),
                })}
              </li>
            )}
          </ul>
        </section>
      )}

      <Tabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        label={t('share.tabsLabel')}
        className="mt-6"
      />

      <div className="mt-6">
        {tab === 'overview' &&
          (overview.isLoading ? (
            <Skeleton className="h-96 w-full" aria-busy="true" />
          ) : overview.data ? (
            <PatientOverview overview={overview.data} shareId={shareId} />
          ) : (
            <ErrorState onRetry={overview.refetch} />
          ))}

        {tab === 'documents' && (
          <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
            <nav aria-label={td('share.documents')}>
              <h2 className="mb-2 text-eyebrow text-muted">{td('share.documents')}</h2>
              <ul className="space-y-2">
                {data.documents.map((d) => (
                  <li key={d.id}>
                    <button
                      type="button"
                      aria-current={d.id === selected ? 'true' : undefined}
                      onClick={() => setParams({ tab: 'documents', doc: d.id }, { replace: true })}
                      className={cn(
                        'w-full rounded-md border px-4 py-3 text-left transition-colors',
                        d.id === selected
                          ? 'border-teal-600 bg-teal-50'
                          : 'border-line bg-surface hover:bg-subtle',
                      )}
                    >
                      <span className="block text-body font-semibold text-ink">{d.title}</span>
                      <span className="block text-small text-muted">
                        {d.facility} · {formatDate(d.date, lang)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            <div>{selected && <DocumentViewer shareId={shareId} documentId={selected} />}</div>
          </div>
        )}

        {tab === 'records' &&
          (overview.data ? (
            <PatientRecords patientId={overview.data.share.patientId} />
          ) : (
            <Skeleton className="h-48 w-full" aria-busy="true" />
          ))}
      </div>

      <FollowUpDialog open={followUp} onOpenChange={setFollowUp} shareId={shareId} />
    </ProtectedSurface>
  )
}
