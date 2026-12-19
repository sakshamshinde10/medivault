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
import { demoAccounts } from '@/mocks/fixtures/users'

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

  return (
    <AuthLayout>
      <h1 className="text-h1">{t('login.title')}</h1>
      <p className="mt-2 text-body text-muted">{t('login.subtitle')}</p>

      <form onSubmit={handleSubmit(submit)} noValidate className="mt-8 space-y-4">
        {serverError && (
          <p
            role="alert"
            className="rounded-md border border-conflict-line bg-conflict-bg px-4 py-3 text-small font-medium text-conflict-fg"
          >
            {serverError}
          </p>
        )}
        <div>
          <Label htmlFor="email">{t('fields.email')}</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder={t('fields.emailPlaceholder')}
            invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
            {...register('email')}
          />
          <FieldError id="email-error">{errors.email && t(errors.email.message)}</FieldError>
        </div>
        <div>
          <Label htmlFor="password">{t('fields.password')}</Label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          <FieldError id="password-error">
            {errors.password && t(errors.password.message)}
          </FieldError>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isLoading}>
          {t('login.submit')}
        </Button>
      </form>

      <p className="mt-6 text-center text-small text-muted">
        {t('login.noAccount')}{' '}
        <Link to="/register" className="font-semibold text-teal-700 hover:underline">
          {t('login.createOne')}
        </Link>
      </p>

      <div className="mt-8 rounded-md border border-line bg-subtle p-4">
        <p className="text-small font-bold text-ink">{t('login.demoTitle')}</p>
        <p className="mt-0.5 text-small text-muted">{t('login.demoBody')}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isLoading}
            onClick={() => submit(demoAccounts.patient)}
          >
            {t('login.demoPatient')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isLoading}
            onClick={() => submit(demoAccounts.doctor)}
          >
            {t('login.demoDoctor')}
          </Button>
        </div>
      </div>
    </AuthLayout>
  )
}
