import { useEffect } from 'react'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useDispatch, useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { selectToasts, toastDismissed } from '@/app/store/uiSlice'
import { cn } from '@/lib/utils/cn'

const TOAST_MS = 5000

const tones = {
  success: { icon: CheckCircle2, accent: 'text-success-fg' },
  error: { icon: XCircle, accent: 'text-conflict-fg' },
  info: { icon: Info, accent: 'text-info-fg' },
}

function Toast({ toast }) {
  const dispatch = useDispatch()
  const { t } = useTranslation()
  const { icon: Icon, accent } = tones[toast.tone] ?? tones.info

  useEffect(() => {
    const timer = setTimeout(() => dispatch(toastDismissed(toast.id)), TOAST_MS)
    return () => clearTimeout(timer)
  }, [dispatch, toast.id])

  return (
    <li className="mv-toast pointer-events-auto flex w-full items-start gap-3 rounded-md border border-line bg-surface p-4 shadow-pop sm:w-96">
      <Icon className={cn('mt-0.5 size-5 shrink-0', accent)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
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
  return (
    <ol
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} />
      ))}
    </ol>
  )
}
