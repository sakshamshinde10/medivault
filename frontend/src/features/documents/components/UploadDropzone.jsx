import { useId, useState } from 'react'
import { FileText, UploadCloud } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useMock } from '@/app/store/baseQuery'
import { UPLOAD_LIMITS } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'

const PDF = 'application/pdf'

// Synthetic samples so the whole flow can be demonstrated without a real file.
const samples = [
  { key: 'blood', name: 'sample-blood-report.pdf', size: 184_320, type: PDF },
  { key: 'prescription', name: 'sample-prescription.pdf', size: 96_256, type: PDF },
  { key: 'discharge', name: 'sample-discharge-summary.pdf', size: 241_664, type: PDF },
]

export function UploadDropzone({ onFiles }) {
  const { t } = useTranslation('documents')
  const inputId = useId()
  const [dragging, setDragging] = useState(false)

  const handleDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length) onFiles(event.dataTransfer.files)
  }

  return (
    <section aria-labelledby={`${inputId}-title`}>
      <h2 id={`${inputId}-title`} className="text-h4">
        {t('upload.title')}
      </h2>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'mt-3 rounded-lg border border-dashed bg-surface px-5 py-8 text-center transition-colors',
          'focus-within:border-teal-600 focus-within:ring-4 focus-within:ring-teal-600/15',
          dragging ? 'border-teal-600 bg-teal-50' : 'border-line-strong',
        )}
      >
        <UploadCloud className="mx-auto size-7 text-teal-700" aria-hidden="true" />
        <p className="mt-3 text-body font-semibold text-ink">{t('upload.drop')}</p>
        <p className="mt-1 text-small text-muted">{t('upload.hint')}</p>
        <input
          id={inputId}
          type="file"
          multiple
          accept={UPLOAD_LIMITS.acceptedMimeTypes.join(',')}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files.length) onFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <Button asChild className="mt-4" variant="secondary">
          <label htmlFor={inputId} className="cursor-pointer">
            {t('upload.choose')}
          </label>
        </Button>
      </div>

      {useMock && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="mr-1 text-small text-muted">{t('upload.samplesTitle')}</p>
          {samples.map(({ key, ...file }) => (
            <Button key={key} variant="ghost" size="sm" onClick={() => onFiles([file])}>
              <FileText aria-hidden="true" />
              {t(`upload.samples.${key}`)}
            </Button>
          ))}
        </div>
      )}
    </section>
  )
}
