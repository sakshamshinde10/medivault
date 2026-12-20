import { useState } from 'react'
import { Download, FlaskConical, Pill } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { apiUrl } from '@/app/store/baseQuery'
import { Button } from '@/components/ui/button'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { formatDate } from '@/lib/date/format'
import { useGetPatientPrescriptionsQuery } from './prescriptionsApi'

/** Fetches the signed PDF with the account's token and saves it; the file is never at a public URL. */
async function savePdf(token, rx) {
  const res = await fetch(`${apiUrl}/patient/prescriptions/${rx.id}/pdf`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  })
  if (!res.ok) throw new Error('pdf')
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = `prescription-${rx.number}.pdf`
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Signed prescriptions (and integrated lab test requests) in the patient's own records.
 * Clearly labelled as doctor-recorded and separate from patient-confirmed records.
 */
export function PatientPrescriptions() {
  const { t, i18n } = useTranslation('clinic')
  const { data } = useGetPatientPrescriptionsQuery()
  const token = useSelector((state) => state.auth.token)
  const [failed, setFailed] = useState(false)
  if (!data || data.length === 0) return null
  return (
    <section aria-labelledby="rx-title">
      <h2 id="rx-title" className="flex items-center gap-2 text-h4">
        <Pill className="size-4 text-teal-700" aria-hidden="true" />
        {t('patientRx.title')}
      </h2>
      <p className="mt-1 text-small text-muted">{t('patientRx.note')}</p>
      {failed && (
        <p role="alert" className="mt-2 text-small text-conflict-fg">
          {t('patientRx.downloadFailed')}
        </p>
      )}
      <ul className="mt-3 space-y-3">
        {data.map((rx) => (
          <li key={rx.id} className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-body font-semibold text-ink">
                  {t('patientRx.from', { doctor: rx.doctorName })}
                </p>
                <p className="text-small text-muted">
                  {rx.number} · {formatDate(rx.signedAt, i18n.language)}
                  {rx.diagnosis && ` · ${rx.diagnosis}`}
                  {' · '}
                  <span className="font-semibold text-teal-800">Doctor-recorded</span>
                </p>
              </div>
              <ClinicStatusBadge status={rx.status} />
            </div>

            {rx.medicines?.length > 0 && (
              <ul className="mt-3 divide-y divide-line text-small">
                {rx.medicines.map((m) => (
                  <li key={m.id} className="py-2">
                    <span className="font-semibold text-ink">
                      {[m.name, m.strength].filter(Boolean).join(' ')}
                    </span>
                    <span className="text-muted">
                      {' '}
                      — {[m.dose, m.route, m.frequency, m.duration].filter(Boolean).join(' · ')}
                    </span>
                    {m.instructions && <span className="block text-muted">{m.instructions}</span>}
                  </li>
                ))}
              </ul>
            )}

            {rx.laboratoryTests?.length > 0 && (
              <div className="mt-3 rounded-lg border border-line bg-subtle/50 p-3">
                <p className="flex items-center gap-1.5 text-small font-semibold text-ink">
                  <FlaskConical className="size-3.5 text-teal-700" aria-hidden="true" />
                  Requested Laboratory Tests
                </p>
                <ul className="mt-1.5 space-y-1 text-small">
                  {rx.laboratoryTests.map((lt) => (
                    <li key={lt.id}>
                      <span className="font-semibold text-ink">{lt.testName}</span>
                      {lt.fastingRequired && (
                        <span className="ml-1.5 text-caption font-semibold text-warning-fg">
                          Fasting
                        </span>
                      )}
                      {lt.priority === 'urgent' && (
                        <span className="ml-1.5 text-caption font-semibold text-conflict-fg">
                          Urgent
                        </span>
                      )}
                      {lt.reason && <span className="block text-muted">{lt.reason}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {rx.advice && <p className="mt-2 text-body text-small">{rx.advice}</p>}
            {rx.followUpDate && (
              <p className="mt-1 text-small text-muted">
                Follow-up: {formatDate(rx.followUpDate, i18n.language)}
              </p>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() =>
                savePdf(token, rx).then(
                  () => setFailed(false),
                  () => setFailed(true),
                )
              }
            >
              <Download aria-hidden="true" />
              {t('patientRx.download')}
            </Button>
            {rx.cancelReason && (
              <p className="mt-2 text-small font-semibold text-conflict-fg">
                {t('patientRx.cancelled', { reason: rx.cancelReason })}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
