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
import { useVerifyQrMutation } from '@/features/sharing/sharingApi'

// Decode on the device, including browsers without BarcodeDetector.
export function QrScannerDialog({ onOpenChange, onCode }) {
  const { t } = useTranslation('clinic')
  const videoRef = useRef(null)
  const [phase, setPhase] = useState('starting')
  const [errorKey, setErrorKey] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const [verify] = useVerifyQrMutation()
  const close = useCallback(() => onOpenChange(false), [onOpenChange])

  useEffect(() => {
    let cancelled = false
    let stream
    let timer
    let video
    const stop = () => {
      clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
      if (video) video.srcObject = null
    }
    const run = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error()
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (cancelled || !videoRef.current) return stop()
        video = videoRef.current
        video.srcObject = stream
        await video.play()
        const { default: decode } = await import('jsqr')
        if (cancelled) return
        setPhase('scanning')
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        const unavailable = () => {
          stop()
          if (!cancelled) setPhase('unavailable')
        }
        stream.getVideoTracks()[0]?.addEventListener('ended', unavailable, { once: true })
        const tick = async () => {
          if (cancelled) return
          if (video.readyState >= 2 && video.videoWidth) {
            const side = Math.min(video.videoWidth, video.videoHeight)
            const size = Math.min(720, side)
            canvas.width = canvas.height = size
            ctx.drawImage(
              video,
              (video.videoWidth - side) / 2,
              (video.videoHeight - side) / 2,
              side,
              side,
              0,
              0,
              size,
              size,
            )
            const hit = decode(ctx.getImageData(0, 0, size, size).data, size, size, {
              inversionAttempts: 'dontInvert',
            })
            if (hit) {
              const token = /^medpass:doctor:([A-Za-z0-9_-]{43})$/.exec(hit.data)?.[1]
              if (!token) setErrorKey('QR_INVALID')
              else {
                stop()
                setErrorKey(null)
                setPhase('verifying')
                const { data, error } = await verify(token)
                if (cancelled) return
                if (data) onCode({ ...data, token })
                else {
                  setErrorKey(error.status === 429 ? 'TOO_MANY' : (error.data?.code ?? 'GENERIC'))
                  setPhase('error')
                }
                return
              }
            }
          }
          timer = setTimeout(() => tick().catch(unavailable), 180)
        }
        await tick()
      } catch (e) {
        stop()
        if (!cancelled)
          setPhase(['NotAllowedError', 'SecurityError'].includes(e.name) ? 'denied' : 'unavailable')
      }
    }
    timer = setTimeout(run, 0)
    return () => {
      cancelled = true
      stop()
    }
  }, [attempt, onCode, verify])

  const retry = () => {
    setPhase('starting')
    setErrorKey(null)
    setAttempt((n) => n + 1)
  }

  const camera = phase === 'starting' || phase === 'scanning' || phase === 'verifying'
  const blocked = phase === 'denied' || phase === 'unavailable' || phase === 'unsupported'

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('scan.title')}</DialogTitle>
          <DialogDescription>{t('scan.instructions')}</DialogDescription>
        </DialogHeader>

        {phase === 'error' ? null : blocked ? (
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
              {t(`scan.errors.${errorKey}`, { defaultValue: t('scan.errors.GENERIC') })}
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
