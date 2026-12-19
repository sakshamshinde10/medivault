import { useState } from 'react'
import { Check, Copy, X } from 'lucide-react'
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

/** Shown once after a share is created: QR for a phone, code and link for everything else. */
export function ShareResult({ share, onClose }) {
  const { t, i18n } = useTranslation('sharing')
  const link = shareLink(share.code)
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
        <div className="w-fit rounded-md border border-line bg-white p-3">
          <QRCodeSVG value={link} size={144} title={t('result.qrLabel')} role="img" />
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
