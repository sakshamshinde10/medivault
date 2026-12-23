import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, FileUp, RotateCw, ScanLine, ZoomIn, ZoomOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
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
import { UPLOAD_LIMITS } from '@/lib/constants'
import { useCheckQualityMutation, useScanPrescriptionMutation } from './ocrApi'

export function ConsentCheck({ checked, onChange }) {
  const { t } = useTranslation('ocr')
  return (
    <label className="flex items-start gap-2 text-body text-small">
      <input
        type="checkbox"
        className="mt-1"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {t('consent')}
    </label>
  )
}

/** Pick or photograph a prescription, check the picture, then send it to be read. */
export function ScanDialog({ open, onOpenChange }) {
  const { t } = useTranslation('ocr')
  const navigate = useNavigate()
  const [file, setFile] = useState(null)
  const [rotation, setRotation] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [consent, setConsent] = useState(false)
  const [problem, setProblem] = useState(null)
  const [checkQuality, quality] = useCheckQualityMutation()
  const [scan, { isLoading }] = useScanPrescriptionMutation()
  const chooser = useRef(null)
  const camera = useRef(null)
  const preview = useMemo(
    () => (file && file.type !== 'application/pdf' ? URL.createObjectURL(file) : null),
    [file],
  )
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  const pick = (next) => {
    if (!next) return
    setRotation(0)
    setZoom(1)
    quality.reset()
    if (!UPLOAD_LIMITS.acceptedMimeTypes.includes(next.type)) return setProblem('type')
    if (next.size > UPLOAD_LIMITS.maxBytes) return setProblem('size')
    setProblem(null)
    setFile(next)
    const body = new FormData()
    body.append('file', next)
    checkQuality(body)
  }

  const submit = async () => {
    setProblem(null)
    const body = new FormData()
    body.append('consent', 'true')
    body.append('rotation', String(rotation))
    body.append('file', file)
    try {
      const { documentId } = await scan(body).unwrap()
      onOpenChange(false)
      navigate(`/app/documents/${documentId}`)
    } catch (err) {
      setProblem(err?.data?.code === 'DUPLICATE' ? 'duplicate' : 'server')
    }
  }

  const issues = [...new Set((quality.data?.pages ?? []).flatMap((p) => p.issues))]
  const input = (ref, extra) => (
    <input
      ref={ref}
      type="file"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        pick(e.target.files[0])
        e.target.value = ''
      }}
      {...extra}
    />
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('scan.title')}</DialogTitle>
          <DialogDescription>{t('scan.body')}</DialogDescription>
        </DialogHeader>
        {input(chooser, { accept: UPLOAD_LIMITS.acceptedMimeTypes.join(',') })}
        {input(camera, { accept: 'image/*', capture: 'environment' })}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            pick(e.dataTransfer.files[0])
          }}
          className="rounded-xl border border-dashed border-teal-600/40 bg-tint-teal/60 p-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => camera.current.click()}>
              <Camera aria-hidden="true" />
              {file ? t('scan.retake') : t('scan.camera')}
            </Button>
            <Button variant="secondary" onClick={() => chooser.current.click()}>
              <FileUp aria-hidden="true" />
              {t('scan.choose')}
            </Button>
            <span className="text-small text-muted">{file?.name ?? t('scan.drop')}</span>
          </div>
          {preview && (
            <>
              <div className="mt-3 flex gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('scan.rotate')}
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                >
                  <RotateCw aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('viewer.zoomOut')}
                  disabled={zoom <= 1}
                  onClick={() => setZoom((z) => z - 0.5)}
                >
                  <ZoomOut aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('viewer.zoomIn')}
                  disabled={zoom >= 3}
                  onClick={() => setZoom((z) => z + 0.5)}
                >
                  <ZoomIn aria-hidden="true" />
                </Button>
              </div>
              <div className="h-72 overflow-auto rounded-lg bg-surface">
                <img
                  src={preview}
                  alt={t('scan.preview')}
                  className="mx-auto max-h-full object-contain transition-transform"
                  style={{ transform: `rotate(${rotation}deg) scale(${zoom})` }}
                />
              </div>
            </>
          )}
        </div>
        <div aria-live="polite" className="mt-3 text-small">
          {quality.isLoading && <p className="text-muted">{t('quality.checking')}</p>}
          {issues.length > 0 && (
            <div className="rounded-md bg-warning-bg px-3 py-2 text-warning-fg">
              <p className="font-semibold">{t('quality.title')}</p>
              <ul className="list-disc pl-5">
                {issues.map((issue) => (
                  <li key={issue}>{t(`quality.${issue}`)}</li>
                ))}
              </ul>
            </div>
          )}
          {problem && (
            <p role="alert" className="text-conflict-fg">
              {t(`scan.errors.${problem}`)}
            </p>
          )}
        </div>
        <div className="mt-3">
          <ConsentCheck checked={consent} onChange={setConsent} />
        </div>
        <DialogFooter>
          <Button size="lg" disabled={!file || !consent} loading={isLoading} onClick={submit}>
            <ScanLine aria-hidden="true" />
            {t('scan.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
