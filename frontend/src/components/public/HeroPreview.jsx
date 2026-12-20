import { useEffect, useRef, useState } from 'react'
import { Check, Droplet, RotateCcw, ShieldAlert, ShieldCheck, ShieldOff } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils/cn'

const DEMO_PASSPORT_ID = 'MP-4821-2026'
const MAX_TILT_DEG = 10

/**
 * Hero product showcase: dark MedPass Health Passport card with an overlapping
 * time-limited Doctor Access Key QR card (interactive 3D cursor tilt + revoke toggle).
 */
export function HeroPreview() {
  const { t } = useTranslation('public')
  const [revoked, setRevoked] = useState(false)

  const stageRef = useRef(null)
  const cardRef = useRef(null)
  const glareRef = useRef(null)
  const watermarkRef = useRef(null)
  const contentRef = useRef(null)
  const qrCardRef = useRef(null)
  const rafRef = useRef(null)
  const reducedMotionRef = useRef(false)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotionRef.current = mq.matches
    const onChange = (e) => {
      reducedMotionRef.current = e.matches
    }
    mq.addEventListener?.('change', onChange)
    return () => {
      mq.removeEventListener?.('change', onChange)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const applyTransform = (nx, ny, active) => {
    const card = cardRef.current
    if (!card) return

    const ease = active
      ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1)'
    const fadeEase = active ? 'opacity 180ms ease-out' : 'opacity 450ms ease-out'

    const rx = active ? (-ny * MAX_TILT_DEG).toFixed(2) : 0
    const ry = active ? (nx * MAX_TILT_DEG).toFixed(2) : 0
    const scale = active ? 1.02 : 1

    card.style.transition = ease
    card.style.transform = `rotateX(${rx}deg) rotateY(${ry}deg) scale3d(${scale}, ${scale}, ${scale})`

    if (glareRef.current) {
      const gx = ((nx + 1) * 50).toFixed(1)
      const gy = ((ny + 1) * 50).toFixed(1)
      glareRef.current.style.transition = fadeEase
      glareRef.current.style.opacity = active ? '1' : '0'
      glareRef.current.style.background = `radial-gradient(28rem circle at ${gx}% ${gy}%, rgba(153, 246, 228, 0.24), rgba(255, 255, 255, 0.08) 32%, transparent 65%)`
    }

    if (watermarkRef.current) {
      watermarkRef.current.style.transition = ease
      watermarkRef.current.style.transform = active
        ? `translate3d(${(-nx * 14).toFixed(1)}px, ${(-ny * 10).toFixed(1)}px, 0)`
        : 'translate3d(0, 0, 0)'
    }

    if (contentRef.current) {
      contentRef.current.style.transition = ease
      contentRef.current.style.transform = active
        ? `translate3d(${(nx * 7).toFixed(1)}px, ${(ny * 5).toFixed(1)}px, 0)`
        : 'translate3d(0, 0, 0)'
    }

    if (qrCardRef.current) {
      qrCardRef.current.style.transition = ease
      qrCardRef.current.style.transform = active
        ? `translate3d(${(nx * 10).toFixed(1)}px, ${(ny * 8).toFixed(1)}px, 52px)`
        : 'translate3d(0, 0, 36px)'
    }
  }

  const handlePointerMove = (e) => {
    if (reducedMotionRef.current || e.pointerType === 'touch') return
    const el = stageRef.current
    if (!el) return

    const rect = el.getBoundingClientRect()
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1))
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1))

    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => applyTransform(nx, ny, true))
  }

  const handlePointerLeave = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => applyTransform(0, 0, false))
  }

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative mx-auto w-full max-w-[36rem] pb-14 sm:pb-12"
      style={{ perspective: '1100px' }}
    >
      {/* Ambient soft glow behind the passport card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-5 rounded-[2rem] bg-gradient-to-tr from-teal-300/35 via-transparent to-sky-400/20 blur-2xl"
      />

      <figure
        ref={cardRef}
        aria-label={t('preview.window')}
        className="relative will-change-transform"
        style={{
          transformStyle: 'preserve-3d',
          transform: 'rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
        }}
      >
        {/* Main Dark Health Passport Card */}
        <div
          className="relative overflow-hidden rounded-[1.35rem] border border-white/15 px-5 pt-5 pb-12 text-white shadow-[0_24px_60px_-15px_rgba(7,22,42,0.48)] sm:min-h-[19.5rem] sm:px-7 sm:pt-7 sm:pb-7"
          style={{
            background:
              'radial-gradient(110% 95% at 88% 8%, rgba(20, 184, 166, 0.30) 0%, rgba(12, 74, 110, 0.22) 38%, rgba(7, 22, 42, 0) 68%), linear-gradient(135deg, #071426 0%, #0b2038 55%, #072936 100%)',
          }}
        >
          {/* Subtle diagonal glass sheen matching card texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-1/2 -skew-x-12 bg-gradient-to-l from-teal-400/[0.08] via-white/[0.03] to-transparent"
          />

          {/* Cursor-following specular glare */}
          <div
            ref={glareRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 opacity-0 mix-blend-screen"
          />

          {/* Subtle oversized MedPass watermark (deeper parallax layer) */}
          <img
            ref={watermarkRef}
            src="/images/medpass-icon.png"
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 bottom-2 w-60 opacity-[0.18] will-change-transform select-none sm:w-72"
          />

          {/* Foreground passport details (raised parallax layer) */}
          <div
            ref={contentRef}
            className="relative z-10 flex h-full flex-col justify-between gap-7 will-change-transform sm:min-h-[16rem]"
          >
            {/* Top Brand & Verification Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/images/medpass-icon.png"
                  alt=""
                  aria-hidden="true"
                  className="h-7 w-auto shrink-0 object-contain sm:h-8"
                />
                <span className="text-[0.6875rem] font-semibold tracking-[0.14em] text-slate-300/90 uppercase sm:text-xs">
                  {t('preview.cardTitle')}
                </span>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-3 py-1 text-[0.6875rem] font-semibold text-emerald-100 backdrop-blur-xs sm:text-xs">
                <ShieldCheck className="size-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                {t('preview.verifiedBadge')}
              </span>
            </div>

            {/* Holder Identity & Medical Pills */}
            <div className="max-w-[66%] space-y-3.5 sm:max-w-[72%] sm:space-y-4">
              <div>
                <p className="text-[1.05rem] leading-tight font-extrabold tracking-[0.025em] text-white uppercase sm:text-[1.4rem]">
                  {t('preview.holderLabel')}: {t('preview.holderName')}
                </p>
                <p className="mt-1.5 font-mono text-[0.6875rem] font-medium tracking-[0.05em] text-slate-300/85 uppercase sm:text-[0.8125rem] sm:tracking-[0.06em]">
                  {t('preview.passportIdLabel')}: {DEMO_PASSPORT_ID}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-950/60 px-2.5 py-1 text-[0.6875rem] font-semibold text-rose-50 backdrop-blur-xs sm:px-3 sm:py-1.5 sm:text-xs">
                  <ShieldAlert className="size-3 shrink-0 text-rose-300 sm:size-3.5" aria-hidden="true" />
                  {t('preview.allergy')}
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/45 bg-sky-950/55 px-2.5 py-1 text-[0.6875rem] font-semibold text-sky-50 backdrop-blur-xs sm:px-3 sm:py-1.5 sm:text-xs">
                  <Droplet className="size-3 shrink-0 text-sky-300 sm:size-3.5" aria-hidden="true" />
                  {t('preview.bloodGroup')}
                </span>
              </div>
            </div>

            {/* Bottom Trust Badge */}
            <div className="max-w-[54%] pt-1 sm:max-w-[70%]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[0.625rem] leading-tight font-medium text-slate-200 backdrop-blur-xs sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-xs">
                <Check className="size-3 shrink-0 text-emerald-300 sm:size-3.5" aria-hidden="true" />
                {t('preview.trustBadge')}
              </span>
            </div>
          </div>
        </div>

        {/* Floating Doctor Access Key QR Card (elevated 3D layer on desktop, same overlap on mobile) */}
        <figcaption
          ref={qrCardRef}
          className={cn(
            'absolute right-1.5 -bottom-11 z-20 w-[8.5rem] rounded-2xl border border-slate-200/90 bg-white p-2.5 text-center shadow-[0_24px_55px_-12px_rgba(7,22,42,0.36)] ring-1 ring-white will-change-transform',
            'sm:-right-4 sm:-bottom-10 sm:w-[12.25rem] sm:p-3.5',
          )}
          style={{ transform: 'translate3d(0, 0, 36px)' }}
        >
          <span
            className={cn(
              'inline-flex w-full items-center justify-center gap-1 rounded-full px-1.5 py-0.5 text-[0.5625rem] leading-tight font-bold tracking-tight sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[0.625rem]',
              revoked
                ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-500/20'
                : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-500/25',
            )}
          >
            {revoked ? (
              <>
                <ShieldOff className="size-2.5 shrink-0 sm:size-3" aria-hidden="true" />
                {t('preview.qrRevoked')}
              </>
            ) : (
              <>
                <span className="relative flex size-1.5 shrink-0 sm:size-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500 sm:size-2" />
                </span>
                {t('preview.qrActive')}
              </>
            )}
          </span>

          <div
            className={cn(
              'mx-auto mt-2 grid size-[5.25rem] place-items-center rounded-xl border border-slate-100 bg-white p-1.5 shadow-xs transition-opacity duration-200 sm:mt-3 sm:size-[7.5rem] sm:p-2',
              revoked && 'opacity-25 grayscale',
            )}
          >
            <QRCodeSVG
              value={`https://medpass.app/access/${DEMO_PASSPORT_ID}`}
              size={104}
              level="M"
              fgColor="#07182b"
              bgColor="#ffffff"
              title={t('preview.qrTitle')}
              className="h-auto w-full"
            />
          </div>

          <p className="mt-1.5 text-[0.625rem] font-medium text-slate-600 sm:mt-2.5 sm:text-xs">
            {t('preview.qrLabel')}
          </p>

          <button
            type="button"
            onClick={() => setRevoked((prev) => !prev)}
            className={cn(
              'mt-1.5 inline-flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[0.6875rem] font-semibold shadow-xs transition-colors focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none sm:mt-2.5 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs',
              revoked
                ? 'border-teal-600/30 bg-teal-50 text-teal-800 hover:bg-teal-100'
                : 'border-slate-200 bg-white text-navy-900 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700',
            )}
          >
            {revoked ? (
              <>
                <RotateCcw className="size-3 sm:size-3.5" aria-hidden="true" />
                {t('preview.restore')}
              </>
            ) : (
              t('preview.revoke')
            )}
          </button>
        </figcaption>
      </figure>
    </div>
  )
}
