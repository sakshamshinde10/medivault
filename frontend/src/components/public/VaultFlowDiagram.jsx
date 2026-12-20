import { useEffect, useState } from 'react'
import { ArrowDown, FileText, FlaskConical, Lock, RotateCcw, ShieldOff } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils/cn'

// Card height = 112px, gap = 14px => total column height = 112*3 + 14*2 = 364px.
// Centers: card 1 = 56px, card 2 = 182px, card 3 = 308px.
const RECORDS = [
  { id: 'clinic', icon: FileText, path: 'M 0 56 C 46 56, 42 162, 90 162', dur: '2.6s', begin: '0s' },
  { id: 'lab', icon: FlaskConical, path: 'M 0 182 L 90 182', dur: '2.2s', begin: '0.5s' },
  {
    id: 'discharge',
    icon: FileText,
    path: 'M 0 308 C 46 308, 42 202, 90 202',
    dur: '2.8s',
    begin: '1s',
  },
]

const HOUR_SECONDS = 3600

function formatTime(totalSeconds) {
  const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0')
  const secs = String(totalSeconds % 60).padStart(2, '0')
  return `${mins}:${secs}`
}

function nowStamp() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/**
 * Open, borderless interactive flow diagram:
 * scattered medical records -> patient-owned MedPass Vault -> revocable Doctor View.
 */
export function VaultFlowDiagram({ className }) {
  const { t } = useTranslation('public')
  const [selectedIds, setSelectedIds] = useState(() => RECORDS.map((r) => r.id))
  const [accessOn, setAccessOn] = useState(true)
  const [secondsLeft, setSecondsLeft] = useState(HOUR_SECONDS - 1)
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [log, setLog] = useState(() => ({
    tone: 'active',
    key: 'initial',
    params: { count: 3, total: 3 },
    time: nowStamp(),
  }))

  const activeCount = selectedIds.length
  const isLive = accessOn && activeCount > 0

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e) => setReducedMotion(e.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    if (!isLive) return undefined
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : HOUR_SECONDS))
    }, 1000)
    return () => window.clearInterval(id)
  }, [isLive])

  const toggleRecord = (id) => {
    const exists = selectedIds.includes(id)
    const next = exists ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]
    setSelectedIds(next)
    setLog({
      tone: exists ? (next.length === 0 ? 'off' : 'info') : 'active',
      key: exists ? 'recordRemoved' : 'recordAdded',
      params: {
        name: t(`vaultFlow.records.${id}.title`),
        count: next.length,
        total: RECORDS.length,
      },
      time: nowStamp(),
    })
  }

  const toggleAccess = () => {
    const next = !accessOn
    setAccessOn(next)
    if (next) {
      setSecondsLeft(HOUR_SECONDS)
      setLog({
        tone: activeCount > 0 ? 'active' : 'info',
        key: 'accessRestored',
        params: { count: activeCount, total: RECORDS.length },
        time: nowStamp(),
      })
    } else {
      setLog({
        tone: 'off',
        key: 'accessRevoked',
        params: {},
        time: nowStamp(),
      })
    }
  }

  return (
    <div className={cn('relative w-full py-2', className)}>
      {/* Soft ambient teal glow behind the Vault (no outer box or border rings) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 size-[22rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-teal-300/20 blur-3xl"
      />

      {/* Spacious, aligned horizontal flow on desktop; seamless connected stack on mobile */}
      <div className="relative z-10 grid items-center gap-0 lg:grid-cols-[minmax(12rem,1.08fr)_5.75rem_auto_5.75rem_minmax(12.5rem,0.98fr)]">
        {/* Left: 3 fixed-height record cards (exact 364px height to align with SVG arrows) */}
        <ul
          className="grid gap-3.5 sm:grid-cols-3 lg:grid-cols-1"
          aria-label={t('vaultFlow.recordsLabel')}
        >
          {RECORDS.map(({ id, icon: Icon }) => {
            const selected = selectedIds.includes(id)
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleRecord(id)}
                  className={cn(
                    'flex w-full cursor-pointer flex-col justify-center rounded-2xl border px-4 py-2.5 text-left transition-all duration-200 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none lg:h-[112px]',
                    selected
                      ? 'border-slate-200/90 bg-white shadow-[0_12px_30px_-14px_rgba(7,22,42,0.18)] hover:-translate-y-0.5 hover:border-teal-400/70'
                      : 'border-dashed border-slate-300 bg-white/60 opacity-50 hover:opacity-80',
                  )}
                >
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={cn(
                        'grid size-8 shrink-0 place-items-center rounded-lg transition-colors',
                        selected ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-400',
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <p className="truncate text-[0.9375rem] font-bold text-navy-900">
                      {t(`vaultFlow.records.${id}.title`)}
                    </p>
                  </div>
                  <p className="mt-1.5 shrink-0 truncate text-small font-medium text-navy-800/90">
                    {t(`vaultFlow.records.${id}.source`)}
                  </p>
                  <p className="shrink-0 truncate text-caption text-muted">
                    {t(`vaultFlow.records.${id}.meta`)}
                  </p>
                </button>
              </li>
            )
          })}
        </ul>

        {/* Curved Dashed Arrows (exact 364px height, pixel-matched to the 3 card centers) */}
        <div aria-hidden="true" className="hidden h-[364px] w-full items-center lg:flex">
          <svg
            viewBox="0 0 96 364"
            className="h-[364px] w-full overflow-visible"
            fill="none"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <marker
                id="mv-vault-arrow-on"
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 1 1 L 7 4 L 1 7 z" fill="#0d9488" />
              </marker>
              <marker
                id="mv-vault-arrow-off"
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 1 1 L 7 4 L 1 7 z" fill="#cbd5e1" />
              </marker>
            </defs>
            {RECORDS.map(({ id, path, dur, begin }) => {
              const selected = selectedIds.includes(id)
              return (
                <g key={id}>
                  <path
                    d={path}
                    stroke={selected ? '#14b8a6' : '#cbd5e1'}
                    strokeWidth="2"
                    strokeDasharray="4 5"
                    strokeLinecap="round"
                    markerEnd={
                      selected ? 'url(#mv-vault-arrow-on)' : 'url(#mv-vault-arrow-off)'
                    }
                    className={cn(
                      'transition-colors duration-300',
                      selected ? 'opacity-90' : 'opacity-65',
                    )}
                  />
                  {selected && !reducedMotion && (
                    <circle r="3.5" fill="#0d9488">
                      <animateMotion dur={dur} begin={begin} repeatCount="indefinite" path={path} />
                    </circle>
                  )}
                </g>
              )
            })}
          </svg>
        </div>

        {/* Mobile/Tablet Vertical Dashed Connector -> Vault */}
        <div aria-hidden="true" className="flex flex-col items-center lg:hidden">
          <span className="h-5 border-l-2 border-dashed border-teal-400" />
          <span className="grid size-7 place-items-center rounded-full bg-teal-50 text-teal-700">
            <ArrowDown className="size-4" />
          </span>
          <span className="h-5 border-l-2 border-dashed border-teal-400" />
        </div>

        {/* Center: MedPass Vault Hub */}
        <div
          className="mx-auto flex size-[12.5rem] flex-col items-center justify-center rounded-[1.75rem] border border-teal-400/40 p-5 text-center text-white shadow-[0_26px_60px_-18px_rgba(7,22,42,0.58)] lg:size-[13rem]"
          style={{
            background:
              'radial-gradient(90% 80% at 50% 25%, rgba(20, 184, 166, 0.30) 0%, rgba(11, 35, 64, 0) 65%), linear-gradient(155deg, #07172b 0%, #0b223d 55%, #071828 100%)',
          }}
        >
          <img
            src="/images/medpass-icon.png"
            alt=""
            aria-hidden="true"
            className="h-14 w-auto shrink-0 object-contain drop-shadow-[0_8px_18px_rgba(20,184,166,0.35)]"
          />
          <p className="mt-4 text-xs font-bold tracking-[0.14em] text-white uppercase">
            {t('vaultFlow.vaultTitle')}
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[0.75rem] font-semibold text-navy-900">
            <Lock className="size-3.5 shrink-0 text-teal-700" aria-hidden="true" />
            {t('vaultFlow.patientOwned')}
          </span>
        </div>

        {/* Connector + ON/OFF Switch */}
        <div className="relative flex flex-col items-center justify-center py-0 lg:h-[364px] lg:w-full lg:flex-row">
          {/* Vertical mobile/tablet connector line */}
          <span
            aria-hidden="true"
            className={cn(
              'h-7 w-[2.5px] rounded-full transition-colors duration-300 lg:hidden',
              isLive
                ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.45)]'
                : 'border-l-2 border-dashed border-slate-300 bg-transparent',
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              'hidden h-[2.5px] rounded-full transition-colors duration-300 lg:absolute lg:inset-x-0 lg:top-1/2 lg:block lg:-translate-y-1/2',
              isLive
                ? 'bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                : 'border-t-2 border-dashed border-slate-300 bg-transparent',
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-1/2 left-0 hidden size-2.5 -translate-x-1 -translate-y-1/2 rounded-full transition-colors duration-300 lg:block',
              isLive ? 'bg-emerald-500' : 'bg-slate-300',
            )}
          />
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-1/2 right-0 hidden size-2.5 translate-x-1 -translate-y-1/2 rounded-full transition-colors duration-300 lg:block',
              isLive ? 'bg-emerald-500' : 'bg-slate-300',
            )}
          />

          <button
            type="button"
            role="switch"
            aria-checked={accessOn}
            aria-label={t('vaultFlow.switchLabel')}
            onClick={toggleAccess}
            className={cn(
              'relative z-10 inline-flex cursor-pointer items-center gap-2 rounded-full border px-2 py-1 text-[0.6875rem] font-extrabold tracking-wider uppercase shadow-raised transition-all duration-300 focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none',
              accessOn
                ? 'border-emerald-300 bg-white text-emerald-700'
                : 'border-slate-300 bg-slate-100 text-slate-500',
            )}
          >
            {accessOn ? (
              <>
                <span className="pl-1">{t('vaultFlow.on')}</span>
                <span className="size-4 rounded-full bg-emerald-500 shadow-xs" />
              </>
            ) : (
              <>
                <span className="size-4 rounded-full bg-slate-400 shadow-xs" />
                <span className="pr-1">{t('vaultFlow.off')}</span>
              </>
            )}
          </button>

          {/* Vertical mobile/tablet connector line bottom half */}
          <span
            aria-hidden="true"
            className={cn(
              'h-7 w-[2.5px] rounded-full transition-colors duration-300 lg:hidden',
              isLive
                ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.45)]'
                : 'border-l-2 border-dashed border-slate-300 bg-transparent',
            )}
          />
        </div>

        {/* Right: Clean Doctor View Card */}
        <div
          className={cn(
            'mx-auto w-full max-w-[15rem] rounded-2xl border bg-white p-5 text-center shadow-[0_18px_42px_-16px_rgba(7,22,42,0.22)] transition-all duration-300',
            isLive ? 'border-slate-200/90' : 'border-rose-200/80 bg-slate-50/75',
          )}
        >
          <p className="text-[1.0625rem] font-bold text-navy-900">{t('vaultFlow.doctorView')}</p>

          <span
            className={cn(
              'mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-semibold transition-colors',
              isLive ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700',
            )}
          >
            {isLive ? (
              <>
                <span className="relative flex size-2 shrink-0" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
                <span className="font-mono">{formatTime(secondsLeft)}</span>
              </>
            ) : (
              <>
                <ShieldOff className="size-3 shrink-0" aria-hidden="true" />
                {!accessOn ? t('vaultFlow.revokedStatus') : t('vaultFlow.noRecordsStatus')}
              </>
            )}
          </span>

          {/* Clean QR Block with corner brackets */}
          <div className="relative mx-auto mt-4 rounded-xl bg-teal-50/60 p-3.5">
            <div className="relative mx-auto grid size-[7.5rem] place-items-center">
              <span
                aria-hidden="true"
                className="absolute top-0 left-0 size-4 rounded-tl-md border-t-2 border-l-2 border-teal-500/45"
              />
              <span
                aria-hidden="true"
                className="absolute top-0 right-0 size-4 rounded-tr-md border-t-2 border-r-2 border-teal-500/45"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-0 size-4 rounded-bl-md border-b-2 border-l-2 border-teal-500/45"
              />
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 size-4 rounded-br-md border-r-2 border-b-2 border-teal-500/45"
              />

              <div className={cn('transition-all duration-300', !isLive && 'opacity-20 grayscale')}>
                <QRCodeSVG
                  value={`https://medpass.app/vault-demo?docs=${selectedIds.join(',') || 'none'}`}
                  size={96}
                  level="M"
                  fgColor="#07182b"
                  bgColor="transparent"
                  title={t('vaultFlow.qrTitle')}
                />
              </div>
            </div>
            <p className="mt-2 text-caption font-medium text-muted">
              {t('vaultFlow.accessKey')}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleAccess}
            className={cn(
              'mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-small font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:outline-none',
              accessOn
                ? 'border-slate-200 bg-white text-navy-900 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700'
                : 'border-teal-600/30 bg-teal-50 text-teal-800 hover:bg-teal-100',
            )}
          >
            {accessOn ? (
              <>
                <Lock className="size-3.5" aria-hidden="true" />
                {t('vaultFlow.revoke')}
              </>
            ) : (
              <>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {t('vaultFlow.restore')}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Subtle single-line status caption (no box outline) */}
      <p
        role="status"
        aria-live="polite"
        className="relative z-10 mt-6 flex flex-wrap items-center justify-center gap-2 text-center text-caption text-muted"
      >
        <span
          aria-hidden="true"
          className={cn(
            'size-2 rounded-full',
            log.tone === 'active' && 'bg-emerald-500',
            log.tone === 'info' && 'bg-amber-500',
            log.tone === 'off' && 'bg-rose-500',
          )}
        />
        <span>{t(`vaultFlow.log.${log.key}`, log.params)}</span>
        <span className="font-mono text-[0.6875rem] opacity-75">· {log.time}</span>
      </p>
    </div>
  )
}
