import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { CheckCircle2, Stethoscope, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AuthCard, authInputClass, authSubmitClass } from '@/features/auth/components/AuthCard'
import { PasswordMatch, PasswordRequirements } from '@/features/auth/components/PasswordRequirements'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, RequiredFieldsNote, RequiredMark } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { useRegisterMutation } from '@/features/auth/authApi'
import { useSession } from '@/features/auth/useSession'
import { ROLES } from '@/lib/constants'
import { registerSchema } from '@/lib/validation/auth'
import { cn } from '@/lib/utils/cn'

const roleOptions = [
  { value: ROLES.PATIENT, icon: UserRound },
  { value: ROLES.DOCTOR, icon: Stethoscope },
]

function RoleSelector({ value, onChange }) {
  const { t } = useTranslation('auth')
  return (
    <fieldset>
      <legend className="mb-1.5 text-small font-semibold text-ink">
        {t('register.roleLabel')}
        <RequiredMark />
      </legend>
      <div className="grid grid-cols-2 gap-2.5">
        {roleOptions.map(({ value: option, icon: Icon }) => {
          const selected = value === option
          return (
            <label
              key={option}
              className={cn(
                'relative flex min-h-11 cursor-pointer flex-col gap-1.5 rounded-xl border p-2.5 transition-all duration-200 sm:p-3',
                'has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-teal-600/20',
                selected
                  ? 'border-teal-600 bg-teal-50/80 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
              )}
            >
              <input
                type="radio"
                name="role"
                required
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'grid size-8 place-items-center rounded-lg transition-colors duration-200',
                    selected ? 'bg-teal-600/15 text-teal-700' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                {selected && (
                  <CheckCircle2
                    className="size-4.5 shrink-0 text-teal-600 transition-opacity duration-200"
                    aria-hidden="true"
                  />
                )}
              </div>
              <span className="mt-0.5 text-sm font-bold text-navy-900">
                {t(`register.${option}.title`)}
              </span>
              <span className="text-xs leading-relaxed text-slate-600">
                {t(`register.${option}.body`)}
              </span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export default function RegisterPage() {
  const { t } = useTranslation('auth')
  const { start } = useSession()
  const [registerUser, { isLoading }] = useRegisterMutation()
  const [serverError, setServerError] = useState(null)

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: ROLES.PATIENT,
      name: '',
      email: '',
      phoneNumber: '',
      password: '',
      confirmPassword: '',
      registrationNumber: '',
      consent: false,
    },
  })
  const role = useWatch({ control, name: 'role' })
  const password = useWatch({ control, name: 'password' })
  const confirmation = useWatch({ control, name: 'confirmPassword' })

  const submit = async ({ consent: _k, ...values }) => {
    setServerError(null)
    const result = await registerUser(values)
    if (result.error) {
      const code = result.error.data?.code
      setServerError(t(`errors.${code}`, { defaultValue: t('errors.generic') }))
      return
    }
    start(result.data)
  }

  const field = (name) => ({
    invalid: Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    className: authInputClass,
  })
  const error = (name) => (
    <FieldError id={`${name}-error`}>{errors[name] && t(errors[name].message)}</FieldError>
  )

  return (
    <AuthCard wide title={t('register.title')} description={t('register.subtitle')}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-3">
        <RequiredFieldsNote />
        {serverError && (
          <p
            role="alert"
            className="rounded-xl border border-conflict-line bg-conflict-bg px-4 py-3 text-sm font-medium text-conflict-fg"
          >
            {serverError}
          </p>
        )}

        <Controller
          name="role"
          control={control}
          render={({ field: f }) => <RoleSelector value={f.value} onChange={f.onChange} />}
        />
        {role === ROLES.DOCTOR && (
          <p className="rounded-lg bg-slate-50 px-3.5 py-2 text-xs leading-relaxed text-slate-600">
            {t('register.doctorNote')}
          </p>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="name" required className="text-sm font-medium text-navy-900">
            {t('fields.name')}
          </Label>
          <Input id="name" required autoComplete="name" {...field('name')} {...register('name')} />
          {error('name')}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="phoneNumber" required className="text-sm font-medium text-navy-900">
              {t('fields.phoneNumber')}
            </Label>
            <Input
              id="phoneNumber"
              required
              type="tel"
              autoComplete="tel"
              placeholder={t('fields.phonePlaceholder')}
              {...field('phoneNumber')}
              {...register('phoneNumber')}
            />
            {error('phoneNumber')}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-sm font-medium text-navy-900">
              {t('fields.optionalEmail')}
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder={t('fields.emailPlaceholder')}
              {...field('email')}
              {...register('email')}
            />
            {error('email')}
          </div>
        </div>

        {role === ROLES.DOCTOR && (
          <div className="space-y-1.5">
            <Label
              htmlFor="registrationNumber"
              required
              className="text-sm font-medium text-navy-900"
            >
              {t('fields.registrationNumber')}
            </Label>
            <Input
              id="registrationNumber"
              required
              {...field('registrationNumber')}
              {...register('registrationNumber')}
            />
            {error('registrationNumber')}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="password" required className="text-sm font-medium text-navy-900">
              {t('fields.password')}
            </Label>
            <PasswordInput
              id="password"
              required
              autoComplete="new-password"
              {...field('password')}
              aria-describedby={errors.password ? 'password-error password-hint' : 'password-hint'}
              {...register('password')}
            />
            {error('password')}
            <PasswordRequirements id="password-hint" password={password} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword" required className="text-sm font-medium text-navy-900">
              {t('fields.confirmPassword')}
            </Label>
            <PasswordInput
              id="confirmPassword"
              required
              autoComplete="new-password"
              {...field('confirmPassword')}
              {...register('confirmPassword')}
            />
            {error('confirmPassword')}
            {!errors.confirmPassword && <PasswordMatch password={password} confirmation={confirmation} />}
          </div>
        </div>

        <div className="pt-1">
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-slate-600">
            <input
              type="checkbox"
              required
              className="mt-0.5 size-4.5 shrink-0 rounded accent-teal-600"
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? 'consent-error' : undefined}
              {...register('consent')}
            />
            <span>
              {t('register.consent')}
              <RequiredMark />
            </span>
          </label>
          {error('consent')}
        </div>

        <Button type="submit" size="lg" className={authSubmitClass} loading={isLoading}>
          {t('register.submit')}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        {t('register.haveAccount')}{' '}
        <Link to="/login" className="font-semibold text-teal-700 hover:underline">
          {t('register.signIn')}
        </Link>
      </p>
    </AuthCard>
  )
}
