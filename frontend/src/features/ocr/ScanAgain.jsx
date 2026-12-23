import { useState } from 'react'
import { ScanLine } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useStartOcrMutation } from './ocrApi'
import { ConsentCheck } from './ScanDialog'

/** Offers the handwriting reader for a prescription that went through the ordinary upload. */
export function ScanAgain({ documentId }) {
  const { t } = useTranslation('ocr')
  const [consent, setConsent] = useState(false)
  const [start, { isLoading, isError }] = useStartOcrMutation()
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-body font-semibold text-ink">{t('again.title')}</p>
      <p className="mt-1 text-small text-muted">{t('again.body')}</p>
      <div className="mt-2">
        <ConsentCheck checked={consent} onChange={setConsent} />
      </div>
      {isError && (
        <p role="alert" className="mt-2 text-small text-conflict-fg">
          {t('scan.errors.server')}
        </p>
      )}
      <Button
        variant="secondary"
        className="mt-3"
        disabled={!consent}
        loading={isLoading}
        onClick={() => start({ documentId, consent: true })}
      >
        <ScanLine aria-hidden="true" />
        {t('again.action')}
      </Button>
    </div>
  )
}
