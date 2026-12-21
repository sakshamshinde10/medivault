import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthCard, authInputClass, authSubmitClass } from '@/features/auth/components/AuthCard'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label, RequiredFieldsNote } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { useEnrollPhoneMutation, useLoginMutation } from '@/features/auth/authApi'
import { useSession } from '@/features/auth/useSession'
import { enrollPhoneSchema, loginSchema } from '@/lib/validation/auth'

export default function LoginPage() {
  const { t } = useTranslation('auth')
  const { state } = useLocation()
  const { start } = useSession()
  const [login, { isLoading }] = useLoginMutation()
  const [enroll, { isLoading: enrolling }] = useEnrollPhoneMutation()
  const [setup, setSetup] = useState(false)
  const [serverError, setServerError] = useState(null)

  const {
    register,
    handleSubmit,
    clearErrors,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(setup ? enrollPhoneSchema : loginSchema),
    defaultValues: { phoneNumber: '', email: '', password: '', stayLoggedIn: false },
  })

  const submit = async (values) => {
    setServerError(null)
    const result = await (setup ? enroll(values) : login(values))
    if (result.error) {
      const code = result.error.data?.code
      setServerError(t(`errors.${code}`, { defaultValue: t('errors.generic') }))
      return
    }
    start(result.data, state?.from)
  }

  return (
    <AuthCard
      title={t(setup ? 'login.setupTitle' : 'login.title')}
      description={t(setup ? 'login.setupIntro' : 'login.subtitle')}
    >
      {state?.passwordReset && (
        <p role="status" className="mb-4 rounded-lg bg-success-bg p-3 text-small text-success-fg">
          {t('recovery.done')}
        </p>
      )}
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        <RequiredFieldsNote />
        {serverError && (
          <p
            role="alert"
            className="rounded-xl border border-conflict-line bg-conflict-bg px-4 py-3 text-sm font-medium text-conflict-fg"
          >
            {serverError}
          </p>
        )}
        {setup && (
          <div className="space-y-1.5">
            <Label htmlFor="email" required className="text-sm font-medium text-navy-900">
              {t('fields.email')}
            </Label>
            <Input
              id="email"
              required
              type="email"
              autoComplete="email"
              placeholder={t('fields.emailPlaceholder')}
              invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              className={authInputClass}
              {...register('email')}
            />
            <FieldError id="email-error">{errors.email && t(errors.email.message)}</FieldError>
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="phoneNumber" required className="text-sm font-medium text-navy-900">
            {t('fields.phoneNumber')}
          </Label>
          <Input
            id="phoneNumber"
            required
            type="tel"
            autoComplete="username"
            placeholder={t('fields.phonePlaceholder')}
            invalid={Boolean(errors.phoneNumber)}
            aria-describedby={errors.phoneNumber ? 'phoneNumber-error' : undefined}
            className={authInputClass}
            {...register('phoneNumber')}
          />
          <FieldError id="phoneNumber-error">
            {errors.phoneNumber && t(errors.phoneNumber.message)}
          </FieldError>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="password" required className="text-sm font-medium text-navy-900">
              {t('fields.password')}
            </Label>
            <Link to="/forgot-password" className="text-sm font-semibold text-teal-800 hover:underline">
              {t('recovery.link')}
            </Link>
          </div>
          <PasswordInput
            id="password"
            required
            autoComplete="current-password"
            invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'password-error' : undefined}
            className={authInputClass}
            {...register('password')}
          />
          <FieldError id="password-error">
            {errors.password && t(errors.password.message)}
          </FieldError>
        </div>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-navy-900">
          <input type="checkbox" className="size-4 accent-teal-700" {...register('stayLoggedIn')} />
          {t('login.stayLoggedIn')}
        </label>
        <Button
          type="submit"
          size="lg"
          className={authSubmitClass}
          loading={isLoading || enrolling}
        >
          {t(setup ? 'login.setupSubmit' : 'login.submit')}
        </Button>
      </form>

      <button
        type="button"
        className="mt-3 min-h-11 w-full rounded-md text-center text-sm font-semibold text-teal-800 hover:underline focus-visible:ring-2 focus-visible:ring-teal-700"
        disabled={isLoading || enrolling}
        onClick={() => {
          clearErrors()
          setServerError(null)
          setSetup(!setup)
        }}
      >
        {t(setup ? 'login.backToSignIn' : 'login.setupTitle')}
      </button>

      <p className="mt-2 text-center text-sm text-slate-600">
        {t('login.noAccount')}{' '}
        <Link to="/register" className="font-semibold text-teal-700 hover:underline">
          {t('login.createOne')}
        </Link>
      </p>
    </AuthCard>
  )
}
