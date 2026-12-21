import { useTranslation } from 'react-i18next'
import { Select } from '@/features/profile/components/fields'
import { useGetDoctorSharesQuery } from '../doctorApi'

/** A patient chooser for forms. Lists only shares the doctor can still act on. */
export function ShareSelect({ id, value, onChange, invalid, required }) {
  const { t } = useTranslation('clinic')
  const { data } = useGetDoctorSharesQuery()
  const active = (data ?? []).filter((s) => s.status === 'active')
  return (
    <Select
      id={id}
      value={value}
      invalid={invalid}
      required={required}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{t('picker.choose')}</option>
      {active.map((s) => (
        <option key={s.id} value={s.id}>
          {s.patientName}
        </option>
      ))}
    </Select>
  )
}
