import { useTranslation } from 'react-i18next'
import { PrintBrand } from '@/components/clinic/PrintBrand'
import { formatDate, formatDateTime } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const MARK = {
  draft: 'draft',
  finalised: 'unsigned',
  cancelled: 'cancelled',
  superseded: 'superseded',
}

/**
 * High-quality printable prescription layout with separate Medicines and Laboratory Investigations
 * sections. Draft or unsigned sheets carry a watermark; signature appears only once signed.
 */
export function PrescriptionSheet({ rx, doctor, patient, showHistoricalFields = true }) {
  const { t, i18n } = useTranslation('clinic')
  const lang = i18n.language
  const mark = MARK[rx.status]
  const meds = (rx.medicines ?? []).filter((m) => m.name?.trim())
  const tests = (rx.laboratoryTests ?? []).filter((lt) => lt.testName?.trim())
  const patientCode = rx.patientCode ?? patient?.patientCode

  return (
    <article
      aria-label={t('prescriptions.sheet')}
      className="print-sheet relative overflow-hidden rounded-xl border border-line bg-white p-5 text-ink shadow-card md:p-8"
    >
      {mark && (
        <div
          aria-hidden="true"
          className={cn(
            'font-display pointer-events-none absolute inset-0 z-10 grid -rotate-[24deg] place-items-center text-center text-5xl font-extrabold tracking-widest uppercase sm:text-7xl',
            rx.status === 'cancelled' ? 'text-conflict-fg/25' : 'text-faint/30',
          )}
        >
          {t(`prescriptions.watermark.${mark}`)}
        </div>
      )}

      <PrintBrand title={t('prescriptions.sheetTitle')} number={rx.number} doctor={doctor} />

      <div className="mt-4 grid gap-4 text-small sm:grid-cols-2">
        <section aria-label={t('prescriptions.doctor')}>
          <h3 className="text-eyebrow text-muted">{t('prescriptions.doctor')}</h3>
          <p className="mt-1 text-body font-semibold">{rx.doctorName}</p>
          {doctor?.qualifications && <p>{doctor.qualifications}</p>}
          {doctor?.specialty && <p>{doctor.specialty}</p>}
          {(rx.registrationNumber || doctor?.registrationNumber) && (
            <p>
              {t('prescriptions.regNo', { no: rx.registrationNumber || doctor.registrationNumber })}
            </p>
          )}
          {doctor?.clinicName && <p>{doctor.clinicName}</p>}
          {doctor?.clinicAddress && <p>{doctor.clinicAddress}</p>}
          {doctor?.phone && <p>{doctor.phone}</p>}
        </section>
        <section aria-label={t('prescriptions.patient')}>
          <h3 className="text-eyebrow text-muted">{t('prescriptions.patient')}</h3>
          <p className="mt-1 text-h4 font-bold text-navy-900">{rx.patientName ?? patient?.name}</p>
          {patientCode && (
            <p className="mt-1 inline-block rounded border border-navy-900/20 bg-navy-900/5 px-2 py-0.5 font-mono text-caption font-bold text-navy-900">
              ID: {patientCode}
            </p>
          )}
          {(rx.patientAge ?? patient?.age) != null && (
            <p>{t('overview.age', { age: rx.patientAge ?? patient.age })}</p>
          )}
          {(rx.patientGender ?? patient?.gender) && (
            <p>{t(`overview.gender.${rx.patientGender ?? patient.gender}`)}</p>
          )}
          <p>
            {t('prescriptions.date', {
              date: formatDate(rx.signedAt ?? rx.createdAt ?? new Date(), lang),
            })}
          </p>
        </section>
      </div>

      {rx.diagnosis && (
        <div className="mt-4 rounded-lg border border-navy-900/15 bg-tint-navy px-4 py-3">
          <p className="text-caption font-semibold tracking-wide text-muted uppercase">
            {t('prescriptions.diagnosis')}
          </p>
          <p className="mt-0.5 text-body font-bold text-navy-900">{rx.diagnosis}</p>
        </div>
      )}

      {meds.length > 0 && (
        <section className="mt-5">
          <h3 className="text-eyebrow text-teal-800">{t('prescriptions.medicines')}</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-left text-small">
              <thead>
                <tr className="border-b-2 border-navy-900 text-muted">
                  <th scope="col" className="py-2 pr-2 font-semibold">
                    #
                  </th>
                  <th scope="col" className="py-2 pr-2 font-semibold">
                    {t('prescriptions.fields.name')}
                  </th>
                  <th scope="col" className="py-2 pr-2 font-semibold">
                    {t('prescriptions.fields.dose')}
                  </th>
                  <th scope="col" className="py-2 pr-2 font-semibold">
                    {t('prescriptions.fields.frequency')}
                  </th>
                  <th scope="col" className="py-2 pr-2 font-semibold">
                    {t('prescriptions.fields.duration')}
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    {t('prescriptions.fields.instructions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {meds.map((m, i) => (
                  <tr key={m.id ?? i} className="align-top">
                    <td className="py-2 pr-2">{i + 1}</td>
                    <td className="py-2 pr-2 font-semibold">
                      {m.name}
                      {(m.strength || m.form || (showHistoricalFields && m.route)) && (
                        <span className="block font-normal text-muted">
                          {[m.strength, m.form, showHistoricalFields && m.route]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                      {(m.genericName || m.brandName) && (
                        <span className="block text-caption font-normal text-muted">
                          {[
                            m.genericName ? `Generic: ${m.genericName}` : null,
                            m.brandName ? `Brand: ${m.brandName}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-2">
                      {m.dose}
                      {showHistoricalFields && m.quantity && (
                        <span className="block text-caption text-muted">Qty: {m.quantity}</span>
                      )}
                    </td>
                    <td className="py-2 pr-2">{m.frequency}</td>
                    <td className="py-2 pr-2">{m.duration}</td>
                    <td className="py-2">{m.instructions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tests.length > 0 && (
        <section className="mt-5">
          <h3 className="text-eyebrow text-teal-800">Laboratory Investigations</h3>
          <ul className="mt-2 divide-y divide-line border-t border-b border-line text-small">
            {tests.map((lt, i) => (
              <li key={lt.id ?? i} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {i + 1}. {lt.testName}
                  </span>
                  <span className="flex flex-wrap gap-1.5 text-caption font-semibold">
                    {lt.category && <span className="text-muted">{lt.category}</span>}
                    {lt.fastingRequired && <span className="text-warning-fg">Fasting</span>}
                    {lt.priority === 'urgent' && <span className="text-conflict-fg">Urgent</span>}
                  </span>
                </div>
                {lt.reason && <p className="text-muted">Reason: {lt.reason}</p>}
                {lt.instructions && <p className="text-muted">{lt.instructions}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {meds.length === 0 && tests.length === 0 && (
        <p className="mt-4 text-small text-muted">{t('prescriptions.noMedicines')}</p>
      )}

      {rx.advice && (
        <p className="mt-4 text-body">
          <span className="font-semibold">{t('prescriptions.advice')}: </span>
          {rx.advice}
        </p>
      )}

      {rx.followUpDate && (
        <p className="mt-3 text-body">
          <span className="font-semibold">Follow-up Date: </span>
          {formatDate(rx.followUpDate, lang)}
        </p>
      )}

      {rx.status === 'cancelled' && rx.cancelReason && (
        <p className="mt-4 text-body font-semibold text-conflict-fg">
          {t('prescriptions.cancelledBecause', { reason: rx.cancelReason })}
        </p>
      )}

      <div className="mt-8 flex flex-wrap items-end justify-between gap-6">
        <p className="max-w-sm text-caption text-muted">{t('prescriptions.disclaimer')}</p>
        <div className="w-60">
          {rx.signedAt ? (
            <div className="border-b border-ink pb-2">
              <p className="font-display text-lg text-navy-900 italic">{rx.signedBy}</p>
              <p className="text-caption text-muted">
                {t('prescriptions.signedOn', { date: formatDateTime(rx.signedAt, lang) })}
              </p>
              <p className="text-caption text-muted">{t('prescriptions.demoSignature')}</p>
            </div>
          ) : (
            <div className="h-16 border-b border-dashed border-ink" />
          )}
          <p className="mt-1 text-caption text-muted">
            {rx.signedAt
              ? t('prescriptions.signatureOf', { name: rx.doctorName })
              : t('prescriptions.signatureArea')}
          </p>
        </div>
      </div>
    </article>
  )
}
