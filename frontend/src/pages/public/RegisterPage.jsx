import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { CheckCircle2, Stethoscope, UserRound } from 'lucide-react'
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
    <div
      role="radiogroup"
      aria-label={t('register.roleLabel')}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      {roleOptions.map(({ value: option, icon: Icon }) => {
        const selected = value === option
        return (
          <label
            key={option}
            className={cn(
              'relative flex min-h-11 cursor-pointer flex-col gap-1.5 rounded-xl border p-4 transition-all duration-200',
              'has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-teal-600/20',
              selected
                ? 'border-teal-600 bg-teal-50/80 shadow-xs'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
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
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  'grid size-9 place-items-center rounded-lg transition-colors duration-200',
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
            <span className="text-xs leading-relaxed text-slate-500">
              {t(`register.${option}.body`)}
            </span>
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
      phoneNumber: '',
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

  const inputClass =
    'h-11 rounded-[11px] border-slate-200 bg-white px-3.5 text-sm text-navy-900 transition-colors focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 md:h-11'

  const field = (name) => ({
    invalid: Boolean(errors[name]),
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
    className: inputClass,
  })
  const error = (name) => (
    <FieldError id={`${name}-error`}>{errors[name] && t(errors[name].message)}</FieldError>
  )

  return (
    <AuthLayout>
      <div className="mv-auth-card-in w-full max-w-[560px] rounded-3xl border border-slate-200 bg-white p-7 shadow-[0_12px_48px_rgba(15,23,42,0.08)] sm:p-10">
        <div className="mb-7">
          <h1 className="text-[30px] leading-tight font-bold tracking-tight text-navy-900 sm:text-[32px]">
            {t('register.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{t('register.subtitle')}</p>
        </div>

        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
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
            <Label htmlFor="name" className="text-sm font-medium text-navy-900">
              {t('fields.name')}
            </Label>
            <Input id="name" autoComplete="name" {...field('name')} {...register('name')} />
            {error('name')}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phoneNumber" className="text-sm font-medium text-navy-900">
              {t('fields.phoneNumber')}
            </Label>
            <Input
              id="phoneNumber"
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

          {role === ROLES.DOCTOR && (
            <div className="space-y-1.5">
              <Label htmlFor="registrationNumber" className="text-sm font-medium text-navy-900">
                {t('fields.registrationNumber')}
              </Label>
              <Input
                id="registrationNumber"
                {...field('registrationNumber')}
                {...register('registrationNumber')}
              />
              {error('registrationNumber')}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-sm font-medium text-navy-900">
              {t('fields.password')}
            </Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              {...field('password')}
              {...register('password')}
            />
            {errors.password ? (
              error('password')
            ) : (
              <p className="text-xs text-slate-500">{t('fields.passwordHint')}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword" className="text-sm font-medium text-navy-900">
              {t('fields.confirmPassword')}
            </Label>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              {...field('confirmPassword')}
              {...register('confirmPassword')}
            />
            {error('confirmPassword')}
          </div>

          <div className="pt-1">
            <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-slate-600">
              <input
                type="checkbox"
                className="mt-0.5 size-4.5 shrink-0 rounded accent-teal-600"
                aria-invalid={errors.consent ? true : undefined}
                aria-describedby={errors.consent ? 'consent-error' : undefined}
                {...register('consent')}
              />
              <span>{t('register.consent')}</span>
            </label>
            {error('consent')}
          </div>

          <Button
            type="submit"
            size="lg"
            className="mt-2 h-12 w-full rounded-[11px] bg-teal-700 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-teal-600 active:scale-[0.99]"
            loading={isLoading}
          >
            {t('register.submit')}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          {t('register.haveAccount')}{' '}
          <Link to="/login" className="font-semibold text-teal-700 hover:underline">
            {t('register.signIn')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
