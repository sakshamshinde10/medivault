import { useTranslation } from 'react-i18next'
import { ageYears } from '@/lib/validation/profile'

const Item = ({ label, children }) => (
  <div>
    <dt className="text-small font-semibold text-muted">{label}</dt>
    <dd className="mt-0.5 text-body font-semibold text-ink">{children}</dd>
  </div>
)

const List = ({ items, none }) =>
  items.length === 0 ? (
    <span className="font-normal text-muted">{none}</span>
  ) : (
    <ul className="space-y-0.5">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  )

/** What the patient told us themselves. Labelled as self-reported, apart from document-backed data. */
export function ProfileSummary({ profile }) {
  const { t } = useTranslation(['passport', 'profile'])
  const p = (key, opts) => t(key, { ns: 'profile', ...opts })
  const none = t('profile.none')
  const phoneLine = `${profile.emergencyName} · ${p(`emergency.relationships.${profile.emergencyRelationship}`)} · ${profile.emergencyPhone}`

  return (
    <section
      aria-labelledby="p-profile"
      className="mx-auto mb-6 max-w-3xl rounded-lg border border-line bg-surface px-6 py-6 md:px-10 print:max-w-none print:border-0 print:p-0"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="p-profile" className="text-h3">
          {t('profile.title')}
        </h2>
        <p className="text-caption text-muted">{t('profile.selfReported')}</p>
      </div>
      <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <Item label={t('profile.ageLabel')}>
          {t('profile.age', { count: ageYears(profile.dateOfBirth) })}
        </Item>
        {profile.gender && (
          <Item label={p('personal.gender')}>{p(`personal.genders.${profile.gender}`)}</Item>
        )}
        {profile.bloodGroup && <Item label={p('personal.bloodGroup')}>{profile.bloodGroup}</Item>}
        <Item label={`${p('physical.height')} / ${p('physical.weight')}`}>
          {profile.heightCm ?? '–'} / {profile.weightKg}
        </Item>
        {profile.contactPhone && (
          <Item label={p('personal.contactPhone')}>{profile.contactPhone}</Item>
        )}
        <Item label={p('location.city')}>
          {profile.city}, {profile.state} {profile.pinCode}
        </Item>
        <Item label={p('emergency.title')}>{phoneLine}</Item>
        <Item label={p('medical.conditions.label')}>
          <List items={profile.conditions} none={none} />
        </Item>
        <Item label={p('medical.medications.label')}>
          <List items={profile.medications} none={none} />
        </Item>
        <Item label={p('medical.surgeries.label')}>
          <List items={profile.surgeries} none={none} />
        </Item>
        <Item label={p('medical.hospitalisations.label')}>
          <List items={profile.hospitalisations} none={none} />
        </Item>
      </dl>
    </section>
  )
}
