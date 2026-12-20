import { useState } from 'react'
import { Download, Pill } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { apiUrl, useMock } from '@/app/store/baseQuery'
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
 * Signed prescriptions in the patient's own records. They are stored apart from uploaded documents
 * and, by themselves, give the issuing doctor no wider access than the patient already chose.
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
                </p>
              </div>
              <ClinicStatusBadge status={rx.status} />
            </div>
            <ul className="mt-3 divide-y divide-line text-small">
              {rx.medicines.map((m) => (
                <li key={m.id} className="py-2">
                  <span className="font-semibold text-ink">
                    {[m.name, m.strength].filter(Boolean).join(' ')}
                  </span>
                  <span className="text-muted">
                    {' '}
                    — {[m.dose, m.frequency, m.duration].filter(Boolean).join(' · ')}
                  </span>
                  {m.instructions && <span className="block text-muted">{m.instructions}</span>}
                </li>
              ))}
            </ul>
            {rx.advice && <p className="mt-2 text-body text-small">{rx.advice}</p>}
            {!useMock && (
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
            )}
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
