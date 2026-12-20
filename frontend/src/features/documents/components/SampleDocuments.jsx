import { useState } from 'react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { useMock } from '@/app/store/baseQuery'
import { Button } from '@/components/ui/button'
import { DEMO_PATIENT_ID } from '@/mocks/fixtures'

const PDF = 'application/pdf'
const samples = [
  { key: 'blood', name: 'sample-blood-report.pdf', size: 184_320, type: PDF },
  { key: 'prescription', name: 'sample-prescription.pdf', size: 96_256, type: PDF },
  { key: 'discharge', name: 'sample-discharge-summary.pdf', size: 241_664, type: PDF },
]

/** A quiet option for the demo account. Only offered with the mock API. */
export function SampleDocuments({ onFiles }) {
  const { t } = useTranslation('documents')
  const [open, setOpen] = useState(false)
  const userId = useSelector((state) => state.auth.user?.id)
  // Sample documents carry the demo story, so only the demo account is offered them.
  if (!useMock || userId !== DEMO_PATIENT_ID) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="link" size="sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {t('upload.trySample')}
      </Button>
      {open &&
        samples.map(({ key, ...file }) => (
          <Button key={key} variant="secondary" size="sm" onClick={() => onFiles([file])}>
            {t(`upload.samples.${key}`)}
          </Button>
        ))}
    </div>
  )
}
