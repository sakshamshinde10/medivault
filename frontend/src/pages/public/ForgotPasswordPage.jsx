import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { AuthCard, authInputClass, authSubmitClass } from '@/features/auth/components/AuthCard'
import { recoveryRequest } from '@/features/auth/recoveryRequest'
import { forgotPasswordSchema } from '@/lib/validation/auth'

export default function ForgotPasswordPage() {
  const { t, i18n } = useTranslation('auth')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState(null)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' },
  })
  const send = async (values) => {
    setError(null)
    try {
      await recoveryRequest('forgot-password', { ...values, language: i18n.resolvedLanguage ?? 'en' })
      setSent(true)
    } catch (failure) {
      setError(failure.code ?? 'generic')
    }
  }
  return (
    <AuthCard title={t('recovery.forgotTitle')} description={t('recovery.intro')}>
      {sent ? <p role="status" className="mb-3 rounded-lg bg-success-bg p-3 text-small text-success-fg">{t('recovery.sent')}</p> : (
        <form onSubmit={handleSubmit(send)} noValidate className="space-y-4">
          <div>
            <Label htmlFor="recovery-email" required>{t('fields.email')}</Label>
            <Input id="recovery-email" required type="email" autoComplete="email" className={authInputClass}
              invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'recovery-email-error' : undefined} {...register('email')} />
            <FieldError id="recovery-email-error">{errors.email && t(errors.email.message)}</FieldError>
          </div>
          <FieldError>{error && t(`recovery.errors.${error}`, { defaultValue: t('recovery.errors.generic') })}</FieldError>
          <Button type="submit" className={authSubmitClass} loading={isSubmitting}>{t('recovery.send')}</Button>
        </form>
      )}
      <Link className="mt-4 block text-center text-sm font-semibold text-teal-800 hover:underline" to="/login">{t('login.backToSignIn')}</Link>
    </AuthCard>
  )
}
