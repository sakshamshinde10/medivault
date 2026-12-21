import { zodResolver } from '@hookform/resolvers/zod'
import { Save } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { accessibilitySet, toastAdded, languageChanged } from '@/app/store/uiSlice'
import { Button } from '@/components/ui/button'
import { ChronoSelect } from '@/components/ui/chrono-select'
import { Input, RequiredFieldsNote } from '@/components/ui/input'
import { LANGUAGES } from '@/lib/constants'
import {
  ACCESSIBILITY_OPTIONS,
  BLOOD_GROUPS,
  GENDERS,
  INDIAN_STATES,
  RELATIONSHIPS,
} from '@/lib/constants/india'
import { LIST_FIELDS, profileSchema } from '@/lib/validation/profile'
import { toApiBody } from '../profileForm'
import { useSaveProfileMutation } from '../profileApi'
import { describedBy } from '../describedBy'
import { Field, FormSection, Select } from './fields'
import { ListField } from './ListField'

const checkbox =
  'mt-0.5 size-5 shrink-0 rounded-sm border-line-strong accent-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/20'

export function ProfileForm({ initialValues, onSaved }) {
  const { t } = useTranslation('profile')
  const dispatch = useDispatch()
  const [save, { isLoading, isError }] = useSaveProfileMutation()
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(profileSchema), defaultValues: initialValues })

  const err = (name) => errors[name]?.message && t(errors[name].message)
  const props = (name, hint) => ({
    id: `pf-${name}`,
    invalid: Boolean(errors[name]),
    'aria-describedby': describedBy(`pf-${name}`, { hint, error: errors[name] }),
  })

  const onSubmit = async (values) => {
    try {
      await save(toApiBody(values)).unwrap()
      dispatch(languageChanged(values.preferredLanguage))
      dispatch(accessibilitySet(values.accessibility ?? []))
      dispatch(toastAdded({ title: t('saved'), tone: 'success' }))
      onSaved()
    } catch {
      /* isError shows the message below */
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <RequiredFieldsNote />
      <FormSection id="pf-s1" title={t('personal.title')}>
        <Field
          id="pf-fullName"
          required
          label={t('personal.fullName')}
          error={err('fullName')}
          className="sm:col-span-2"
        >
          <Input {...props('fullName')} autoComplete="name" {...register('fullName')} />
        </Field>
        <Field id="pf-dateOfBirth" required label={t('personal.dob')} error={err('dateOfBirth')}>
          <Controller
            control={control}
            name="dateOfBirth"
            render={({ field }) => (
              <ChronoSelect
                id="pf-dateOfBirth"
                required
                value={field.value}
                onChange={field.onChange}
                max={new Date().toISOString().slice(0, 10)}
                fromYear={1920}
                clearable={false}
                invalid={Boolean(errors.dateOfBirth)}
                aria-describedby={describedBy('pf-dateOfBirth', { error: errors.dateOfBirth })}
              />
            )}
          />
        </Field>
        <Field id="pf-gender" required label={t('personal.gender')} error={err('gender')}>
          <Select {...props('gender')} {...register('gender')}>
            <option value="">{t('select')}</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {t(`personal.genders.${g}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          id="pf-contactPhone"
          required
          label={t('personal.contactPhone')}
          hint={t('personal.contactPhoneHint')}
          error={err('contactPhone')}
        >
          <Input
            {...props('contactPhone', true)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            {...register('contactPhone')}
          />
        </Field>
        <Field
          id="pf-bloodGroup"
          label={t('personal.bloodGroup')}
          optional
          error={err('bloodGroup')}
        >
          <Select {...props('bloodGroup')} {...register('bloodGroup')}>
            <option value="">{t('select')}</option>
            {BLOOD_GROUPS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </Select>
        </Field>
      </FormSection>

      <FormSection id="pf-s2" title={t('physical.title')}>
        <Field
          id="pf-heightCm"
          label={t('physical.height')}
          hint={t('physical.heightHint')}
          optional
          error={err('heightCm')}
        >
          <Input
            {...props('heightCm', true)}
            type="number"
            inputMode="decimal"
            step="0.1"
            {...register('heightCm', { valueAsNumber: true })}
          />
        </Field>
        <Field
          id="pf-weightKg"
          required
          label={t('physical.weight')}
          hint={t('physical.weightHint')}
          error={err('weightKg')}
        >
          <Input
            {...props('weightKg', true)}
            type="number"
            inputMode="decimal"
            step="0.1"
            {...register('weightKg', { valueAsNumber: true })}
          />
        </Field>
      </FormSection>

      <FormSection id="pf-s3" title={t('location.title')}>
        <Field
          id="pf-address"
          required
          label={t('location.address')}
          error={err('address')}
          className="sm:col-span-2"
        >
          <Input {...props('address')} autoComplete="street-address" {...register('address')} />
        </Field>
        <Field id="pf-city" required label={t('location.city')} error={err('city')}>
          <Input {...props('city')} autoComplete="address-level2" {...register('city')} />
        </Field>
        <Field id="pf-state" required label={t('location.state')} error={err('state')}>
          <Select {...props('state')} autoComplete="address-level1" {...register('state')}>
            <option value="">{t('select')}</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="pf-pinCode" required label={t('location.pin')} error={err('pinCode')}>
          <Input
            {...props('pinCode')}
            inputMode="numeric"
            maxLength={6}
            autoComplete="postal-code"
            {...register('pinCode')}
          />
        </Field>
      </FormSection>

      <FormSection id="pf-s4" title={t('medical.title')} intro={t('medical.intro')}>
        {LIST_FIELDS.map((name) => (
          <ListField
            key={name}
            name={name}
            control={control}
            register={register}
            error={errors[name]?.text?.message ?? errors[name]?.message}
          />
        ))}
      </FormSection>

      <FormSection id="pf-s5" title={t('emergency.title')} intro={t('emergency.intro')}>
        <Field
          id="pf-emergencyName"
          required
          label={t('emergency.name')}
          error={err('emergencyName')}
        >
          <Input {...props('emergencyName')} {...register('emergencyName')} />
        </Field>
        <Field
          id="pf-emergencyRelationship"
          required
          label={t('emergency.relationship')}
          error={err('emergencyRelationship')}
        >
          <Select {...props('emergencyRelationship')} {...register('emergencyRelationship')}>
            <option value="">{t('select')}</option>
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {t(`emergency.relationships.${r}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          id="pf-emergencyPhone"
          required
          label={t('emergency.phone')}
          hint={t('emergency.phoneHint')}
          error={err('emergencyPhone')}
        >
          <Input
            {...props('emergencyPhone', true)}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            {...register('emergencyPhone')}
          />
        </Field>
      </FormSection>

      <FormSection id="pf-s6" title={t('preferences.title')}>
        <Field
          id="pf-preferredLanguage"
          required
          label={t('preferences.language')}
          error={err('preferredLanguage')}
        >
          <Select {...props('preferredLanguage')} {...register('preferredLanguage')}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} lang={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset className="sm:col-span-2">
          <legend className="text-small font-semibold text-ink">
            {t('preferences.accessibility')}{' '}
            <span className="font-normal text-muted">({t('optional')})</span>
          </legend>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {ACCESSIBILITY_OPTIONS.map((o) => (
              <li key={o}>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 md:min-h-9 md:py-1.5">
                  <input
                    type="checkbox"
                    value={o}
                    className={checkbox}
                    {...register('accessibility')}
                  />
                  <span className="text-body">{t(`preferences.options.${o}`)}</span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      </FormSection>

      <div>
        {Object.keys(errors).length > 0 && (
          <p role="alert" className="mb-3 text-body font-semibold text-conflict-fg">
            {t('fixErrors')}
          </p>
        )}
        {isError && (
          <p role="alert" className="mb-3 text-body text-conflict-fg">
            {t('saveError')}
          </p>
        )}
        <Button type="submit" size="lg" loading={isLoading}>
          <Save aria-hidden="true" />
          {t('submit')}
        </Button>
        <p className="mt-3 max-w-xl text-caption text-muted">{t('privacy')}</p>
      </div>
    </form>
  )
}
