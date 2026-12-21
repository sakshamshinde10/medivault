import { useEffect, useState } from 'react'
import { useDispatch } from 'react-redux'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Label } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { AuthCard, authInputClass, authSubmitClass } from '@/features/auth/components/AuthCard'
import { PasswordRequirements, PasswordMatch } from '@/features/auth/components/PasswordRequirements'
import { recoveryRequest } from '@/features/auth/recoveryRequest'
import { resetPasswordSchema } from '@/lib/validation/auth'
import { signedOut } from '@/features/auth/authSlice'
import { notifyLogout } from '@/features/auth/logoutSignal'

export default function ResetPasswordPage() {
  const { t } = useTranslation('auth')
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  const [validation, setValidation] = useState(/^[A-Za-z0-9_-]{43}$/.test(token ?? '') ? 'checking' : 'RESET_INVALID')
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState(null)
  const { register, handleSubmit, control, setError: setFieldError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '', confirmPassword: '' },
  })
  const [password, confirmation] = useWatch({ control, name: ['password', 'confirmPassword'] })

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname)
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return
    const controller = new AbortController()
    void recoveryRequest('reset-password/check', { token }, controller.signal).then(
      () => setValidation('valid'),
      (failure) => { if (!controller.signal.aborted) setValidation(failure.code ?? 'generic') },
    )
    return () => controller.abort()
  }, [token, retry])

  const reset = async (values) => {
    setError(null)
    try {
      await recoveryRequest('reset-password', { ...values, token })
      dispatch(signedOut())
      notifyLogout()
      navigate('/login', { replace: true, state: { passwordReset: true } })
    } catch (failure) {
      if (failure.code === 'RESET_INVALID') setValidation('RESET_INVALID')
      else if (failure.details?.['body.password']) setFieldError('password', { message: failure.details['body.password'] })
      else setError(failure.code ?? 'generic')
    }
  }
  const message = (key) => t(`recovery.errors.${key}`, { defaultValue: t('recovery.errors.generic') })
  return (
    <AuthCard title={t('recovery.resetTitle')} description={t('recovery.resetIntro')}>
      {validation === 'checking' && <p role="status" className="text-small text-muted">{t('recovery.checking')}</p>}
      {validation === 'valid' ? (
        <form noValidate onSubmit={handleSubmit(reset)} className="space-y-4">
          <div>
            <Label htmlFor="new-password" required>{t('recovery.newPassword')}</Label>
            <PasswordInput id="new-password" required autoComplete="new-password" className={authInputClass}
              aria-describedby="reset-password-rules reset-password-error" invalid={Boolean(errors.password)} {...register('password')} />
            <FieldError id="reset-password-error">{errors.password && t(errors.password.message)}</FieldError>
            <PasswordRequirements id="reset-password-rules" password={password} />
          </div>
          <div>
            <Label htmlFor="new-password-confirm" required>{t('fields.confirmPassword')}</Label>
            <PasswordInput id="new-password-confirm" required autoComplete="new-password" className={authInputClass}
              invalid={Boolean(errors.confirmPassword)} aria-describedby="reset-confirm-error" {...register('confirmPassword')} />
            <FieldError id="reset-confirm-error">{errors.confirmPassword && t(errors.confirmPassword.message)}</FieldError>
            {!errors.confirmPassword && <PasswordMatch password={password} confirmation={confirmation} />}
          </div>
          <FieldError>{error && message(error)}</FieldError>
          <Button type="submit" className={authSubmitClass} loading={isSubmitting}>{t('recovery.reset')}</Button>
        </form>
      ) : validation !== 'checking' && (
        <div className="space-y-3">
          <FieldError>{message(validation)}</FieldError>
          {validation === 'RESET_INVALID' ? (
            <Link className="text-sm font-semibold text-teal-800 hover:underline" to="/forgot-password">{t('recovery.link')}</Link>
          ) : (
            <Button variant="secondary" onClick={() => { setValidation('checking'); setRetry(retry + 1) }}>{t('recovery.retry')}</Button>
          )}
        </div>
      )}
      <Link className="mt-4 block text-center text-sm font-semibold text-teal-800 hover:underline" to="/login">{t('login.backToSignIn')}</Link>
    </AuthCard>
  )
}
