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
 * The prescription as it prints. A draft or unsigned sheet carries a watermark so it can never be
 * mistaken for a signed one; the signature block appears only once the doctor has signed.
 */
export function PrescriptionSheet({ rx, doctor, patient }) {
  const { t, i18n } = useTranslation('clinic')
  const lang = i18n.language
  const mark = MARK[rx.status]
  const meds = rx.medicines.filter((m) => m.name?.trim())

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
          <p className="mt-1 text-body font-semibold">{rx.patientName ?? patient?.name}</p>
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
        <p className="mt-4 text-body">
          <span className="font-semibold">{t('prescriptions.diagnosis')}: </span>
          {rx.diagnosis}
        </p>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left text-small">
          <caption className="sr-only">{t('prescriptions.medicines')}</caption>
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
            {meds.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-muted">
                  {t('prescriptions.noMedicines')}
                </td>
              </tr>
            ) : (
              meds.map((m, i) => (
                <tr key={m.id ?? i} className="align-top">
                  <td className="py-2 pr-2">{i + 1}</td>
                  <td className="py-2 pr-2 font-semibold">
                    {m.name}
                    {(m.strength || m.form) && (
                      <span className="block font-normal text-muted">
                        {[m.strength, m.form].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-2">{m.dose}</td>
                  <td className="py-2 pr-2">{m.frequency}</td>
                  <td className="py-2 pr-2">{m.duration}</td>
                  <td className="py-2">{m.instructions}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {rx.advice && (
        <p className="mt-4 text-body">
          <span className="font-semibold">{t('prescriptions.advice')}: </span>
          {rx.advice}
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
