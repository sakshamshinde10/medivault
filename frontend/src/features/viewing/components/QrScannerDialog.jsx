import { useCallback, useEffect, useRef, useState } from 'react'
import { CameraOff, Loader2, ScanLine, ShieldAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { openErrorKey } from '../useOpenRecord'
import { parseShareCode } from '../shareCode'

const SCAN_EVERY_MS = 180

/** What the browser can do: camera access and a built-in QR decoder (no library, no upload). */
const capability = () => {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return 'noCamera'
  if (typeof window.BarcodeDetector === 'undefined') return 'noDecoder'
  return 'ok'
}

/**
 * Live camera preview with a scanning frame. Frames are decoded on this device only; nothing
 * from the camera is stored or sent. Any failure falls back to typing the code.
 *
 * phase: starting | scanning | verifying | error | denied | unavailable | unsupported
 */
export function QrScannerDialog({ open, onOpenChange, onCode }) {
  const { t } = useTranslation('clinic')
  const videoRef = useRef(null)
  const [phase, setPhase] = useState('starting')
  const [errorKey, setErrorKey] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const handled = useRef(false)

  const close = useCallback(() => onOpenChange(false), [onOpenChange])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    let stream = null
    let timer = null
    const videoEl = videoRef.current
    handled.current = false
    const fail = (next) => !cancelled && setPhase(next)

    const supported = capability()
    if (supported !== 'ok') {
      queueMicrotask(() => fail(supported === 'noCamera' ? 'unavailable' : 'unsupported'))
      return undefined
    }

    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
      } catch (error) {
        const denied = error?.name === 'NotAllowedError' || error?.name === 'SecurityError'
        fail(denied ? 'denied' : 'unavailable')
        return
      }
      if (cancelled) return stream.getTracks().forEach((track) => track.stop())
      const video = videoRef.current
      if (!video) return stream.getTracks().forEach((track) => track.stop())
      video.srcObject = stream
      try {
        await video.play()
      } catch {
        /* autoplay blocked: the user can still see nothing, so treat as unavailable */
        return fail('unavailable')
      }
      setPhase('scanning')
      setErrorKey(null)

      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      const tick = async () => {
        if (cancelled || handled.current) return
        try {
          if (video.readyState >= 2) {
            const [hit] = await detector.detect(video)
            if (hit?.rawValue && !handled.current) {
              const code = parseShareCode(hit.rawValue)
              if (!code) {
                setErrorKey('NOT_MEDIVAULT')
              } else {
                handled.current = true
                setPhase('verifying')
                setErrorKey(null)
                try {
                  await onCode(code)
                  // On success the page navigates away; closing keeps the camera released.
                  if (!cancelled) close()
                } catch (error) {
                  setErrorKey(openErrorKey(error))
                  setPhase('error')
                }
                return
              }
            }
          }
        } catch {
          /* a frame that cannot be read is skipped */
        }
        timer = setTimeout(tick, SCAN_EVERY_MS)
      }
      tick()
    }
    run()

    return () => {
      cancelled = true
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
      if (videoEl) videoEl.srcObject = null
    }
  }, [open, attempt, onCode, close])

  const retry = () => {
    setPhase('starting')
    setErrorKey(null)
    setAttempt((n) => n + 1)
  }

  const camera = phase === 'starting' || phase === 'scanning' || phase === 'verifying'
  const blocked = phase === 'denied' || phase === 'unavailable' || phase === 'unsupported'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('scan.title')}</DialogTitle>
          <DialogDescription>{t('scan.instructions')}</DialogDescription>
        </DialogHeader>

        {blocked ? (
          <div role="alert" className="rounded-lg border border-line bg-subtle p-5 text-center">
            <CameraOff className="mx-auto size-8 text-muted" aria-hidden="true" />
            <p className="mt-3 text-body font-semibold text-ink">{t(`scan.${phase}.title`)}</p>
            <p className="mt-1 text-small text-muted">{t(`scan.${phase}.body`)}</p>
          </div>
        ) : (
          <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg bg-navy-950">
            <video
              ref={videoRef}
              muted
              playsInline
              aria-label={t('scan.preview')}
              className={camera ? 'size-full object-cover' : 'hidden'}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[14%] rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(8,18,35,0.45)]"
            />
            {phase === 'starting' && (
              <p className="absolute inset-x-0 bottom-4 text-center text-small font-semibold text-white">
                {t('scan.starting')}
              </p>
            )}
            {phase === 'verifying' && (
              <div className="absolute inset-0 grid place-items-center bg-navy-950/70 text-white">
                <p className="flex items-center gap-2 text-body font-semibold">
                  <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                  {t('scan.verifying')}
                </p>
              </div>
            )}
          </div>
        )}

        <div aria-live="polite" className="mt-3 min-h-6 text-center text-small">
          {phase === 'scanning' && !errorKey && (
            <p className="flex items-center justify-center gap-1.5 text-muted">
              <ScanLine className="size-4" aria-hidden="true" />
              {t('scan.hint')}
            </p>
          )}
          {errorKey && (
            <p role="alert" className="flex items-start justify-center gap-1.5 text-conflict-fg">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t(`scan.errors.${errorKey}`)}
            </p>
          )}
        </div>

        <DialogFooter>
          {(phase === 'error' || phase === 'denied' || phase === 'unavailable') && (
            <Button variant="secondary" onClick={retry}>
              {t('scan.tryAgain')}
            </Button>
          )}
          <Button variant={blocked || phase === 'error' ? 'primary' : 'secondary'} onClick={close}>
            {t('scan.typeInstead')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
