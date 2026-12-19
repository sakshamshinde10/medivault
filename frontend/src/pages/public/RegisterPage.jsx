import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { Stethoscope, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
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
    <div role="radiogroup" aria-label={t('register.roleLabel')} className="grid grid-cols-2 gap-3">
      {roleOptions.map(({ value: option, icon: Icon }) => {
        const selected = value === option
        return (
          <label
            key={option}
            className={cn(
              'flex min-h-11 cursor-pointer flex-col gap-1 rounded-md border p-4 transition-colors',
              'has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-teal-600/20',
              selected
                ? 'border-teal-600 bg-teal-50'
                : 'border-line-strong bg-surface hover:border-faint',
            )}
          >
            <input
              type="radio"
              name="role"
              value={option}
              checked={selected}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            <Icon
              className={cn('size-5', selected ? 'text-teal-700' : 'text-muted')}
              aria-hidden="true"
            />
            <span className="text-body font-bold text-ink">{t(`register.${option}.title`)}</span>
            <span className="text-small text-muted">{t(`register.${option}.body`)}</span>
          </label>
        )
      })}
    </div>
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
      password: '',
      confirmPassword: '',
      registrationNumber: '',
      consent: false,
    },
  })
  const role = useWatch({ control, name: 'role' })

  const submit = async ({ confirmPassword: _c, consent: _k, ...values }) => {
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
  })
  const error = (name) => (
    <FieldError id={`${name}-error`}>{errors[name] && t(errors[name].message)}</FieldError>
  )

  return (
    <AuthLayout>
      <h1 className="text-h1">{t('register.title')}</h1>
      <p className="mt-2 text-body text-muted">{t('register.subtitle')}</p>

      <form onSubmit={handleSubmit(submit)} noValidate className="mt-8 space-y-4">
        {serverError && (
          <p
            role="alert"
            className="rounded-md border border-conflict-line bg-conflict-bg px-4 py-3 text-small font-medium text-conflict-fg"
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
          <p className="text-small text-muted">{t('register.doctorNote')}</p>
        )}

        <div>
          <Label htmlFor="name">{t('fields.name')}</Label>
          <Input id="name" autoComplete="name" {...field('name')} {...register('name')} />
          {error('name')}
        </div>
        <div>
          <Label htmlFor="email">{t('fields.email')}</Label>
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
        {role === ROLES.DOCTOR && (
          <div>
            <Label htmlFor="registrationNumber">{t('fields.registrationNumber')}</Label>
            <Input
              id="registrationNumber"
              {...field('registrationNumber')}
              {...register('registrationNumber')}
            />
            {error('registrationNumber')}
          </div>
        )}
        <div>
          <Label htmlFor="password">{t('fields.password')}</Label>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            {...field('password')}
            {...register('password')}
          />
          {errors.password ? (
            error('password')
          ) : (
            <p className="mt-1.5 text-caption text-muted">{t('fields.passwordHint')}</p>
          )}
        </div>
        <div>
          <Label htmlFor="confirmPassword">{t('fields.confirmPassword')}</Label>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            {...field('confirmPassword')}
            {...register('confirmPassword')}
          />
          {error('confirmPassword')}
        </div>

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-body text-small">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-teal-600"
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? 'consent-error' : undefined}
              {...register('consent')}
            />
            {t('register.consent')}
          </label>
          {error('consent')}
        </div>

        <Button type="submit" size="lg" className="w-full" loading={isLoading}>
          {t('register.submit')}
        </Button>
      </form>

      <p className="mt-6 text-center text-small text-muted">
        {t('register.haveAccount')}{' '}
        <Link to="/login" className="font-semibold text-teal-700 hover:underline">
          {t('register.signIn')}
        </Link>
      </p>
    </AuthLayout>
  )
}
