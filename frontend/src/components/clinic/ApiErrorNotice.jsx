import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Shows a failed request in words, with the server's per-field reasons when it sent any. */
export function ApiErrorNotice({ error }) {
  const { t } = useTranslation('clinic')
  if (!error) return null
  const code = error.data?.code ?? 'GENERIC'
  const details = error.data?.details ? Object.values(error.data.details) : []
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-md border border-conflict-line bg-conflict-bg p-4 text-conflict-fg"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="text-small">
        <p className="font-semibold">
          {t(`errors.${code}`, { defaultValue: t('errors.GENERIC') })}
        </p>
        {details.length > 0 && (
          <ul className="mt-1 list-disc pl-4">
            {details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
