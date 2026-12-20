import { useEffect } from 'react'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { selectHasAccessibility, selectToasts, toastDismissed } from '@/app/store/uiSlice'
import { cn } from '@/lib/utils/cn'

const TOAST_MS = 5000
const HEARING_TOAST_MS = 9000

const tones = {
  success: {
    icon: CheckCircle2,
    accent: 'text-success-fg',
    border: 'border-l-success-fg',
    label: 'Success',
  },
  error: {
    icon: XCircle,
    accent: 'text-conflict-fg',
    border: 'border-l-conflict-fg',
    label: 'Alert',
  },
  info: {
    icon: Info,
    accent: 'text-info-fg',
    border: 'border-l-info-fg',
    label: 'Notice',
  },
}

function Toast({ toast, hearingSupport }) {
  const dispatch = useDispatch()
  const { t } = useTranslation()
  const { icon: Icon, accent, border, label } = tones[toast.tone] ?? tones.info

  useEffect(() => {
    const timer = setTimeout(
      () => dispatch(toastDismissed(toast.id)),
      hearingSupport ? HEARING_TOAST_MS : TOAST_MS,
    )
    return () => clearTimeout(timer)
  }, [dispatch, toast.id, hearingSupport])

  return (
    <li
      role={toast.tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mv-toast pointer-events-auto flex w-full items-start gap-3 rounded-md border border-line bg-surface p-4 shadow-pop sm:w-96',
        hearingSupport && border,
      )}
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', accent)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {hearingSupport && (
          <p className={cn('mb-0.5 text-[0.6875rem] font-bold tracking-wider uppercase', accent)}>
            [{label}] Visual notification
          </p>
        )}
        <p className="text-body font-semibold text-ink">{toast.title}</p>
        {toast.description && <p className="mt-0.5 text-small text-muted">{toast.description}</p>}
      </div>
      <button
        type="button"
        onClick={() => dispatch(toastDismissed(toast.id))}
        aria-label={t('actions.dismiss')}
        className="-m-2 grid size-9 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-ink"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </li>
  )
}

/** Live region for transient confirmations. Mounted once in the root layout. */
export function Toaster() {
  const toasts = useSelector(selectToasts)
  const hearingSupport = useSelector(selectHasAccessibility('hearingSupport'))
  return (
    <ol
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} hearingSupport={hearingSupport} />
      ))}
    </ol>
  )
}
