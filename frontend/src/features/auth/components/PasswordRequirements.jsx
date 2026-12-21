import { Circle, CircleCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils/cn'
import { passwordRules, passwordStrength } from '@/lib/validation/password'

export function PasswordRequirements({ id, password = '' }) {
  const { t } = useTranslation('auth')
  const strength = passwordStrength(password)
  return (
    <div id={id} className="space-y-1.5 text-xs">
      <p className="font-semibold text-muted">{t('password.requirements')}</p>
      <ul className="grid gap-x-3 gap-y-1 sm:grid-cols-2">
        {passwordRules.map(([key, check]) => {
          const met = check(password)
          const Icon = met ? CircleCheck : Circle
          return (
            <li key={key} className={cn('flex items-center gap-1.5 transition-colors', met ? 'text-success-fg' : 'text-muted')}>
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only">{t(met ? 'password.met' : 'password.unmet')} </span>
              {t(`validation.${key}`)}
            </li>
          )
        })}
      </ul>
      {password && (
        <div className="flex items-center gap-2">
          <meter min="0" max="4" value={strength} aria-label={t('password.strength')} className="w-20" />
          <span>{t(`password.strength${strength}`)}</span>
        </div>
      )}
    </div>
  )
}

export function PasswordMatch({ password, confirmation, id }) {
  const { t } = useTranslation('auth')
  if (!confirmation) return null
  const matching = confirmation === password
  return <p id={id} className={cn('text-xs', matching ? 'text-success-fg' : 'text-muted')}>
    {t(matching ? 'password.matches' : 'validation.passwordMismatch')}
  </p>
}
