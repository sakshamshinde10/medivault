import { useId, useState } from 'react'
import { UploadCloud } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { UPLOAD_LIMITS } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'

/** Compact drop area. The file input lives here; the page header's button opens the same one. */
export function UploadDropzone({ onFiles, inputRef }) {
  const { t } = useTranslation('documents')
  const [dragging, setDragging] = useState(false)
  const inputId = useId()

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files)
      }}
      className={cn(
        'flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-dashed bg-tint-teal/60 px-5 py-5 transition-colors',
        'focus-within:border-teal-600 focus-within:ring-4 focus-within:ring-teal-600/15',
        dragging ? 'border-teal-600 bg-tint-teal' : 'border-teal-600/40',
      )}
    >
      <UploadCloud className="hidden size-6 shrink-0 text-teal-700 sm:block" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-56">
        <Label htmlFor={inputId} required className="mb-0 text-body">
          {t('upload.drop')}
        </Label>
        <p className="text-small text-muted">{t('upload.hint')}</p>
      </div>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        required
        multiple
        accept={UPLOAD_LIMITS.acceptedMimeTypes.join(',')}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          if (e.target.files.length) onFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <Button variant="secondary" onClick={() => inputRef.current?.click()}>
        {t('upload.choose')}
      </Button>
    </div>
  )
}
