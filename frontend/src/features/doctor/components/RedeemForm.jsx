import { useCallback, useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Info, KeyRound, QrCode, ShieldCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { QrScannerDialog } from '@/features/viewing/components/QrScannerDialog'
import { openErrorKey, useOpenRecord } from '@/features/viewing/useOpenRecord'
import { endNoticeCleared } from '@/features/viewing/viewingSlice'
import { redeemSchema } from '@/lib/validation/sharing'

/**
 * Where a doctor opens a patient's shared records: scan the QR code or type the share code.
 * Either way the server checks the permission and starts a temporary viewing session.
 */
export function RedeemForm() {
  const { t } = useTranslation('clinic')
  const { t: ts } = useTranslation('sharing')
  const dispatch = useDispatch()
  const [params] = useSearchParams()
  const endedReason = useSelector((s) => s.viewing.endedReason)
  const { open, isLoading } = useOpenRecord()
  const [scanning, setScanning] = useState(false)
  const [errorKey, setErrorKey] = useState(null)
  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm({ resolver: zodResolver(redeemSchema), defaultValues: { code: '' } })

  const linkCode = params.get('code')
  useEffect(() => {
    if (linkCode) {
      setValue('code', linkCode)
    }
  }, [linkCode, setValue])

  const onSubmit = async ({ code }) => {
    setErrorKey(null)
    try {
      await open(code, linkCode ? 'qr' : 'code')
    } catch (error) {
      setErrorKey(openErrorKey(error))
    }
  }

  // The scanner reports failures itself, inside its dialog.
  const onScanned = useCallback((code) => open(code, 'qr'), [open])
  const typeInstead = (next) => {
    setScanning(next)
    if (!next) setTimeout(() => setFocus('code'), 0)
  }

  const fieldError = errors.code && ts(errors.code.message)
  const serverMessage = errorKey && t(`scan.errors.${errorKey}`)

  return (
    <section
      aria-labelledby="open-record-title"
      className="rounded-lg border border-line bg-surface p-5 md:p-6"
    >
      {endedReason && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-md border border-info-line bg-info-bg p-3 text-small text-info-fg"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="flex-1">
            <strong>
              {t(`session.ended.${endedReason}.title`, {
                defaultValue: t('session.ended.CLOSED.title'),
              })}
            </strong>{' '}
            {t(`session.ended.${endedReason}.body`, {
              defaultValue: t('session.ended.CLOSED.body'),
            })}
          </p>
          <button
            type="button"
            onClick={() => dispatch(endNoticeCleared())}
            className="font-semibold underline"
          >
            {t('session.dismiss')}
          </button>
        </div>
      )}

      <h2 id="open-record-title" className="text-h3">
        {t('scan.cardTitle')}
      </h2>
      <p className="mt-1 text-body text-muted">{t('scan.cardIntro')}</p>

      <Button
        type="button"
        size="lg"
        className="mt-4 w-full sm:w-auto"
        onClick={() => setScanning(true)}
      >
        <QrCode aria-hidden="true" />
        {t('scan.button')}
      </Button>

      <p className="my-4 flex items-center gap-3 text-caption text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        {t('scan.or')}
        <span className="h-px flex-1 bg-line" />
      </p>

      <form noValidate onSubmit={handleSubmit(onSubmit)}>
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-56 flex-1">
            <Label htmlFor="redeem-code">{t('scan.codeLabel')}</Label>
            <Input
              id="redeem-code"
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="MV-XXXX-XXXX"
              className="text-figure uppercase"
              invalid={Boolean(errors.code || serverMessage)}
              aria-describedby="redeem-error"
              {...register('code')}
            />
          </div>
          <Button type="submit" variant="secondary" loading={isLoading} className="mt-[1.625rem]">
            <KeyRound aria-hidden="true" />
            {t('scan.submit')}
          </Button>
        </div>
        <FieldError id="redeem-error">{fieldError || serverMessage}</FieldError>
      </form>

      <p className="mt-4 flex items-start gap-2 text-caption text-muted">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        {t('scan.assurance')}
      </p>

      <QrScannerDialog open={scanning} onOpenChange={typeInstead} onCode={onScanned} />
    </section>
  )
}
