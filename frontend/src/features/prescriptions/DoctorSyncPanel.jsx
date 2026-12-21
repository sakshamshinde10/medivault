import { Bell, FlaskConical, Pill, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  MedicalDateBadge,
  PrimaryDiagnosisBadge,
  SourceInformationBadge,
} from '@/components/medical/MedicalHighlights'
import {
  useGetPatientConsultationsQuery,
  useGetPatientLabTestsQuery,
  useGetPatientNotificationsQuery,
} from '@/features/prescriptions/prescriptionsApi'

/**
 * Surfaces finalised consultations, signed prescriptions, and requested laboratory tests created by
 * doctors — clearly labelled as "Doctor-recorded" so they stay distinct from patient-confirmed info.
 */
export function DoctorSyncPanel() {
  const { data: notifications = [] } = useGetPatientNotificationsQuery()
  const { data: consultations = [] } = useGetPatientConsultationsQuery('summary')
  const { data: labTests = [] } = useGetPatientLabTestsQuery('summary')

  if (!notifications.length && !consultations.length && !labTests.length) return null

  return (
    <section aria-labelledby="doctor-updates" className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 id="doctor-updates" className="flex items-center gap-2 text-h4">
            <Bell className="size-4 text-teal-700" aria-hidden="true" />
            Doctor Updates
          </h2>
          <Link to="/app/prescriptions" className="text-small font-semibold text-teal-700 hover:underline">
            View prescriptions
          </Link>
        </div>
        <ul className="mt-3 divide-y divide-line">
          {notifications.slice(0, 5).map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-3">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-teal-50 text-teal-700">
                {n.type === 'consultation' ? (
                  <Stethoscope className="size-4" aria-hidden="true" />
                ) : n.type === 'labTests' ? (
                  <FlaskConical className="size-4" aria-hidden="true" />
                ) : (
                  <Pill className="size-4" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold text-ink">
                  {n.type === 'consultation'
                    ? `Consultation: ${n.title}`
                    : n.type === 'labTests'
                      ? `Lab tests requested (${n.labTestCount})`
                      : `New prescription ${n.title}`}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <MedicalDateBadge label="Date" date={n.at} showRelative tone="teal" />
                  <SourceInformationBadge
                    source="doctorEntered"
                    doctorName={`Dr. ${n.doctorName?.replace(/^Dr\.?\s*/i, '')}`}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-6">
        {labTests.length > 0 && (
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-h4">
              <FlaskConical className="size-4 text-teal-700" aria-hidden="true" />
              Requested Laboratory Tests
            </h3>
            <ul className="mt-3 divide-y divide-line text-small">
              {labTests.slice(0, 5).map((lt) => (
                <li key={lt.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{lt.testName}</span>
                    <span className="text-caption font-semibold text-muted">
                      {lt.priority === 'urgent' ? 'Urgent' : 'Routine'}
                      {lt.fastingRequired ? ' · Fasting' : ''}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <MedicalDateBadge label="Requested" date={lt.requestedAt} />
                    <SourceInformationBadge source="doctorEntered" doctorName={lt.doctorName} />
                    {lt.reason && <span className="text-muted">{lt.reason}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {consultations.length > 0 && (
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h3 className="flex items-center gap-2 text-h4">
              <Stethoscope className="size-4 text-teal-700" aria-hidden="true" />
              Recent Consultations
            </h3>
            <ul className="mt-3 divide-y divide-line text-small">
              {consultations.slice(0, 3).map((c) => (
                <li key={c.id} className="py-2.5">
                  {c.diagnosis ? (
                    <PrimaryDiagnosisBadge diagnosis={c.diagnosis} />
                  ) : (
                    <p className="font-semibold text-navy-900">{c.complaint || 'Consultation'}</p>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <MedicalDateBadge label="Visit" date={c.visitDate} showRelative />
                    <SourceInformationBadge source="doctorEntered" doctorName={c.doctorName} />
                  </div>
                  {c.plan && <p className="mt-1 text-body">{c.plan}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
