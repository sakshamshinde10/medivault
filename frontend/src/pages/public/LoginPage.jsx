import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { useLoginMutation } from '@/features/auth/authApi'
import { useSession } from '@/features/auth/useSession'
import { loginSchema } from '@/lib/validation/auth'

export default function LoginPage() {
  const { t } = useTranslation('auth')
  const { state } = useLocation()
  const { start } = useSession()
  const [login, { isLoading }] = useLoginMutation()
  const [serverError, setServerError] = useState(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  const submit = async (values) => {
    setServerError(null)
    const result = await login(values)
    if (result.error) {
      const code = result.error.data?.code
      setServerError(t(`errors.${code}`, { defaultValue: t('errors.generic') }))
      return
    }
    start(result.data, state?.from)
  }

  const inputClass =
    'h-11 rounded-[11px] border-slate-200 bg-white px-3.5 text-sm text-navy-900 transition-colors focus-visible:border-teal-600 focus-visible:ring-4 focus-visible:ring-teal-600/15 md:h-11'

  return (
    <AuthLayout>
      <div className="mv-auth-card-in w-full max-w-[460px] rounded-3xl border border-slate-200 bg-white p-7 shadow-[0_12px_48px_rgba(15,23,42,0.08)] sm:p-10">
        <div className="mb-7">
          <h1 className="text-[30px] leading-tight font-bold tracking-tight text-navy-900 sm:text-[32px]">
            {t('login.title')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {t('login.subtitle')}
          </p>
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
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-sm font-medium text-navy-900">
              {t('fields.email')}
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder={t('fields.emailPlaceholder')}
              invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              className={inputClass}
              {...register('email')}
            />
            <FieldError id="email-error">{errors.email && t(errors.email.message)}</FieldError>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-sm font-medium text-navy-900">
              {t('fields.password')}
            </Label>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              className={inputClass}
              {...register('password')}
            />
            <FieldError id="password-error">
              {errors.password && t(errors.password.message)}
            </FieldError>
          </div>
          <Button
            type="submit"
            size="lg"
            className="mt-2 h-12 w-full rounded-[11px] bg-teal-700 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-teal-600 active:scale-[0.99]"
            loading={isLoading}
          >
            {t('login.submit')}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          {t('login.noAccount')}{' '}
          <Link to="/register" className="font-semibold text-teal-700 hover:underline">
            {t('login.createOne')}
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}
