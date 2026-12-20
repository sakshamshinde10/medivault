import { useTranslation } from 'react-i18next'
import { formatDate, formatDateTime, formatNumber } from '@/lib/date/format'

const H = ({ children }) => (
  <h2 className="mt-5 mb-1.5 border-b border-black pb-0.5 text-[11pt] font-bold uppercase">
    {children}
  </h2>
)

/** The printed passport: plain, black on white, one column. Hidden on screen. */
export function PrintPassport({ data }) {
  const { t, i18n } = useTranslation('passport')
  const { t: td } = useTranslation('documents')
  const lang = i18n.language
  const none = (list, text) => (list.length === 0 ? <p>{text}</p> : null)
  return (
    <article
      aria-label={t('heading')}
      className="hidden text-[10pt] leading-snug text-black print:block"
    >
      <p className="text-[9pt] tracking-widest uppercase">{t('printTitle')}</p>
      <p className="text-[18pt] font-bold">{data.patient.name}</p>
      {data.patient.patientCode && (
        <p className="font-mono text-[10pt] font-bold">MediVault ID: {data.patient.patientCode}</p>
      )}
      {data.profile && (
        <p className="mt-1 text-[9.5pt]">
          {[
            data.profile.dateOfBirth ? `DOB: ${formatDate(data.profile.dateOfBirth, lang)}` : null,
            data.profile.gender ? `Gender: ${data.profile.gender}` : null,
            data.profile.bloodGroup ? `Blood Group: ${data.profile.bloodGroup}` : null,
            data.profile.contactPhone ? `Phone: ${data.profile.contactPhone}` : null,
            [data.profile.city, data.profile.state].filter(Boolean).join(', ') || null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      <p>{t('generated', { date: formatDateTime(data.generatedAt, lang) })}</p>
      {data.openFlags > 0 && (
        <p className="font-bold">{t('openFlags', { count: data.openFlags })}</p>
      )}

      <H>{t('allergies.title')}</H>
      {none(data.allergies, t('allergies.none'))}
      <ul>
        {data.allergies.map((a) => (
          <li key={a.id}>
            {a.substance} – {t(`reactions.${a.reaction}`, { defaultValue: a.reaction })}
          </li>
        ))}
      </ul>

      <H>{t('medications.title')}</H>
      {none(data.medications, t('medications.none'))}
      <ul>
        {data.medications.flatMap((m) =>
          m.doses.map((d) => (
            <li key={`${m.name}-${d.documentId}`}>
              {m.name} {d.value} · {d.title}, {formatDate(d.date, lang)} ·{' '}
              {d.verified ? t('verified') : t('unverified')}
              {m.conflict ? ` · ${t('medications.differs')}` : ''}
            </li>
          )),
        )}
      </ul>

      <H>{t('conditions.title')}</H>
      {none(data.conditions, t('conditions.none'))}
      <ul>
        {data.conditions.map((c) => (
          <li key={`${c.documentId}-${c.name}`}>
            {c.name} · {c.title}, {formatDate(c.date, lang)} ·{' '}
            {c.verified ? t('verified') : t('unverified')}
          </li>
        ))}
      </ul>

      <H>{t('labs.title')}</H>
      {none(data.labs, t('labs.none'))}
      <ul>
        {data.labs.map((l) => (
          <li key={l.key}>
            {td(`fields.${l.key}`)}:{' '}
            {formatNumber(l.latest.value, lang, { maximumFractionDigits: 2 })} {l.unit} (
            {t('labs.reference', { ...l.reference, unit: l.unit })}) ·{' '}
            {formatDate(l.latest.date, lang)} · {t(`labs.position.${l.position}`)}
          </li>
        ))}
      </ul>

      <H>{t('surgeries.title')}</H>
      {none(data.profile?.surgeries ?? [], t('surgeries.none'))}
      <ul>
        {(data.profile?.surgeries ?? []).map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>

      <H>{t('hospitalisations.title')}</H>
      {none(data.profile?.hospitalisations ?? [], t('hospitalisations.none'))}
      <ul>
        {(data.profile?.hospitalisations ?? []).map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ul>

      {data.profile?.emergencyName && (
        <>
          <H>Emergency Contact</H>
          <p>
            {data.profile.emergencyName}
            {data.profile.emergencyRelationship ? ` (${data.profile.emergencyRelationship})` : ''}
            {data.profile.emergencyPhone ? ` · ${data.profile.emergencyPhone}` : ''}
          </p>
        </>
      )}

      <p className="mt-6 border-t border-black pt-2 text-[8.5pt]">{t('disclaimer')}</p>
    </article>
  )
}
