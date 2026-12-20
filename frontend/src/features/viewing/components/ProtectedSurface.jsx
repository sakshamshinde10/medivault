import { useEffect, useState } from 'react'
import { EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

const block = (event) => event.preventDefault()

/**
 * Wraps shared records with the deterrents a browser can offer: no text selection, copying,
 * cutting, dragging, context menu or print shortcut, and the content is hidden while the window
 * is in the background until the doctor resumes. These raise the effort of casual copying. They
 * cannot prevent a photograph of the screen, an operating-system screenshot or a screen recording.
 */
export function ProtectedSurface({ children, className }) {
  const { t } = useTranslation('clinic')
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    const away = () => setHidden(true)
    const visibility = () => document.hidden && away()
    const keys = (event) => {
      // Screenshot shortcuts (PrintScreen, Win/Cmd+Shift) hide the records right away. The OS may
      // still capture first, so this is best effort.
      const shot =
        event.key === 'PrintScreen' ||
        event.code === 'PrintScreen' ||
        ((event.metaKey || event.getModifierState?.('OS')) && event.shiftKey) ||
        (event.metaKey && event.shiftKey && ['3', '4', '5', 's'].includes(event.key.toLowerCase()))
      if (shot) away()
      if ((event.ctrlKey || event.metaKey) && ['p', 's'].includes(event.key.toLowerCase())) {
        event.preventDefault()
      }
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('blur', away)
    window.addEventListener('keydown', keys)
    window.addEventListener('keyup', keys)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('blur', away)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('keyup', keys)
    }
  }, [])

  return (
    <div
      className={className}
      style={{ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
      onContextMenu={block}
      onCopy={block}
      onCut={block}
      onDragStart={block}
    >
      <div
        className={hidden ? 'pointer-events-none blur-xl select-none' : undefined}
        aria-hidden={hidden || undefined}
        inert={hidden || undefined}
      >
        {children}
      </div>
      {hidden && (
        <div
          role="alertdialog"
          aria-labelledby="resume-title"
          className="fixed inset-0 z-50 grid place-items-center bg-navy-950/70 p-4"
        >
          <div className="max-w-sm rounded-xl bg-surface p-6 text-center shadow-pop">
            <EyeOff className="mx-auto size-8 text-muted" aria-hidden="true" />
            <h2 id="resume-title" className="mt-3 text-h4">
              {t('viewer.hiddenTitle')}
            </h2>
            <p className="mt-1 text-body text-muted">{t('viewer.hiddenBody')}</p>
            <Button autoFocus className="mt-4" onClick={() => setHidden(false)}>
              {t('viewer.resume')}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
