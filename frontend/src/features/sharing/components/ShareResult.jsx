import { useRef, useState } from 'react'
import { Check, Copy, Download, Maximize2, Minimize2, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/date/format'
import { shareLink } from '../shareLink'

function CopyButton({ value, label }) {
  const { t } = useTranslation('sharing')
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        } catch {
          setCopied(false)
        }
      }}
    >
      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span aria-live="polite">{copied ? t('result.copied') : label}</span>
    </Button>
  )
}

/** Renders the QR to a PNG and saves it, so it can be printed or sent. */
function downloadQr(svg, code) {
  const xml = new XMLSerializer().serializeToString(svg)
  const image = new Image()
  image.onload = () => {
    const size = 640
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, size, size)
    ctx.drawImage(image, 0, 0, size, size)
    const a = document.createElement('a')
    a.download = `medivault-share-${code}.png`
    a.href = canvas.toDataURL('image/png')
    a.click()
  }
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`
}

/** Shown once after a share is created: QR for a phone, code and link for everything else. */
export function ShareResult({ share, onClose }) {
  const { t, i18n } = useTranslation('sharing')
  const link = shareLink(share.code)
  const [large, setLarge] = useState(false)
  const qrBox = useRef(null)
  return (
    <section
      aria-labelledby="share-result-title"
      className="rounded-lg border border-teal-600/40 bg-teal-50 p-5 md:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="share-result-title" className="text-h3">
            {t('result.title')}
          </h2>
          <p className="mt-1 text-body">
            {t('result.expires', { date: formatDateTime(share.expiresAt, i18n.language) })}
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('result.close')}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="w-fit shrink-0">
          <div ref={qrBox} className="w-fit rounded-md border border-line bg-white p-3">
            <QRCodeSVG
              value={link}
              size={large ? 280 : 144}
              marginSize={2}
              title={t('result.qrLabel')}
              role="img"
              className="max-w-full"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setLarge((v) => !v)}>
              {large ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
              {large ? t('result.qrSmaller') : t('result.qrLarger')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadQr(qrBox.current.querySelector('svg'), share.code)}
            >
              <Download aria-hidden="true" />
              {t('result.qrDownload')}
            </Button>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-small font-semibold text-muted">{t('result.code')}</p>
          <p className="text-figure text-h2 tracking-wide text-ink">{share.code}</p>
          <p className="mt-3 text-small font-semibold text-muted">{t('result.link')}</p>
          <p className="text-small break-all text-ink">{link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton value={share.code} label={t('result.copyCode')} />
            <CopyButton value={link} label={t('result.copyLink')} />
          </div>
        </div>
      </div>
      <p className="mt-4 text-caption text-muted">{t('result.hint')}</p>
    </section>
  )
}
