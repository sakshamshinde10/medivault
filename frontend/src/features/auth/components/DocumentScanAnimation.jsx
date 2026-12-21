import { useEffect, useRef, useState } from 'react'
import { FileText, Pause, Pill, Play, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function PrescriptionIllustration({ t }) {
  return (
    <div className="auth-paper-slot">
      <div className="auth-prescription" data-paper>
        <div className="auth-paper-header">
          <span className="auth-rx">Rx</span>
          <div>
            <strong>{t('showcase.clinic')}</strong>
            <small>{t('showcase.sample')}</small>
          </div>
        </div>
        <div className="auth-handwriting">
          <span>{t('showcase.medicine')}</span>
          <span>{t('showcase.strength')}</span>
          <span className="auth-smudged">{t('showcase.unclear')}</span>
        </div>
        <svg className="auth-signature" viewBox="0 0 104 38" fill="none" aria-hidden="true">
          <path
            d="M4 27C20 10 33 4 29 14c-2 7-14 18-16 16-4-4 27-17 38-15 9 1-9 10-4 11 4 1 19-9 23-7 3 1-2 6 2 6 5 0 14-5 25-5M24 33c16-3 43-6 67-5"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
        <div className="auth-scan-window">
          <div className="auth-scan-line" data-scan />
        </div>
      </div>
    </div>
  )
}

function StructuredRecordCard({ t }) {
  return (
    <div className="auth-record" data-record>
      <span className="auth-record-title">
        <FileText />
        {t('showcase.record')}
      </span>
      <div className="auth-record-values">
        <span className="auth-record-pill auth-record-medicine" data-value>
          <Pill />
          {t('showcase.medicine')}
        </span>
        <span className="auth-record-pill auth-record-strength" data-value>
          {t('showcase.strength')}
        </span>
        <span className="auth-record-pill auth-record-warning" data-value>
          <TriangleAlert />
          {t('showcase.verify')}
        </span>
      </div>
      <span className="auth-record-foot" data-value>
        <FileText />
        {t('showcase.preserved')}
      </span>
    </div>
  )
}

export function DocumentScanAnimation() {
  const { t } = useTranslation('auth')
  const visual = useRef(null)
  const timeline = useRef(null)
  const pausedByUser = useRef(false)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px) and (prefers-reduced-motion: no-preference)')
    let live = true
    let loading = false
    let media
    const syncVisibility = () => timeline.current?.paused(document.hidden || pausedByUser.current)
    const begin = () => {
      if (!query.matches || loading) return
      loading = true
      void import('gsap').then(({ default: gsap }) => {
        if (!live) return
        media = gsap.matchMedia()
        media.add(query.media, () => {
      const select = gsap.utils.selector(visual.current)
      const stage = visual.current
      const scan = select('[data-scan]')
      const paper = select('[data-paper]')
      const record = select('[data-record]')
      const arrow = select('[data-arrow]')
      const values = select('[data-value]')
      const signals = select('[data-signal]')
      const cycle = gsap.timeline({ repeat: -1, defaults: { ease: 'power2.out' } })
      timeline.current = cycle
      cycle
        .set(scan, { top: '8%', y: 0, opacity: 0 }, 0)
        .fromTo(stage, { opacity: 0.35 }, { opacity: 1, duration: 0.65 }, 0)
        .fromTo(paper, { y: 9 }, { y: 0, duration: 0.8 }, 0)
        .fromTo(record, { opacity: 0.52 }, { opacity: 1, duration: 0.65 }, 2.7)
        .to(scan, { opacity: 1, duration: 0.35 }, 0.7)
        .to(scan, { y: () => scan[0].parentElement.clientHeight * 0.84, duration: 2.1, ease: 'sine.inOut' }, 0.85)
        .to(scan, { opacity: 0, duration: 0.45 }, 2.85)
        .fromTo(arrow, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.3 }, 2.1)
        .fromTo(
          signals,
          { opacity: 0, x: -9 },
          { opacity: 1, x: 7, stagger: 0.19, duration: 0.35 },
          2.45,
        )
        .to(signals, { opacity: 0, stagger: 0.14, duration: 0.55 }, 3.1)
        .fromTo(
          values,
          { opacity: 0, y: 4 },
          { opacity: 1, y: 0, duration: 0.42, stagger: 0.4 },
          3.2,
        )
        .addLabel('complete', 5.2)
        .to(stage, { opacity: 0.35, duration: 0.65, ease: 'sine.inOut' }, 9.15)

          syncVisibility()
          return () => { timeline.current = null }
        })
      }).catch(() => {})
    }
    const frame = requestAnimationFrame(begin)
    query.addEventListener('change', begin)
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      live = false
      cancelAnimationFrame(frame)
      query.removeEventListener('change', begin)
      document.removeEventListener('visibilitychange', syncVisibility)
      media?.revert()
    }
  }, [])

  function toggleAnimation() {
    const cycle = timeline.current
    if (!cycle) return
    if (pausedByUser.current) {
      pausedByUser.current = false
      cycle.restart()
      setPaused(false)
    } else {
      pausedByUser.current = true
      cycle.pause('complete')
      setPaused(true)
    }
  }

  return (
    <div className="auth-scan">
      <div
        className="auth-illustration"
        ref={visual}
        role="img"
        aria-label={t('showcase.description')}
      >
        <div aria-hidden="true" className="absolute inset-0">
          <PrescriptionIllustration t={t} />
          <svg
            className="auth-connector"
            viewBox="0 0 520 260"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M197 150C241 155 234 119 284 119m-9-9 10 9-10 9"
              className="auth-arrow-track"
            />
            <path
              d="M197 150C241 155 234 119 284 119m-9-9 10 9-10 9"
              pathLength="1"
              strokeDasharray="1"
              className="auth-arrow"
              data-arrow
            />
            <circle cx="220" cy="147" r="2" data-signal />
            <circle cx="240" cy="137" r="1.8" data-signal />
            <circle cx="259" cy="123" r="2" data-signal />
          </svg>
          <StructuredRecordCard t={t} />
        </div>
      </div>
      <button
        type="button"
        className="auth-scan-control"
        aria-label={t(paused ? 'showcase.play' : 'showcase.pause')}
        title={t(paused ? 'showcase.play' : 'showcase.pause')}
        onClick={toggleAnimation}
      >
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>
    </div>
  )
}
