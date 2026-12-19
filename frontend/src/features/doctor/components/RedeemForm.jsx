import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRound } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { redeemSchema } from '@/lib/validation/sharing'
import { useRedeemCodeMutation } from '../doctorApi'

export function RedeemForm() {
  const { t } = useTranslation('doctor')
  const { t: ts } = useTranslation('sharing')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [redeem, { isLoading, error }] = useRedeemCodeMutation()
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(redeemSchema), defaultValues: { code: '' } })

  const linkCode = params.get('code')
  useEffect(() => {
    if (linkCode) setValue('code', linkCode)
  }, [linkCode, setValue])

  const onSubmit = async ({ code }) => {
    try {
      const { shareId } = await redeem(code).unwrap()
      navigate(`/doctor/shares/${shareId}`)
    } catch {
      /* the error is shown below */
    }
  }

  const serverMessage =
    error &&
    t(`redeem.errors.${error.data?.code ?? 'GENERIC'}`, {
      defaultValue: t('redeem.errors.GENERIC'),
    })
  const fieldError = errors.code && ts(errors.code.message)

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-lg border border-line bg-surface p-5 md:p-6"
    >
      <h2 className="text-h3">{t('redeem.title')}</h2>
      <p className="mt-1 text-body text-muted">{t('redeem.intro')}</p>
      <div className="mt-4 flex flex-wrap items-start gap-2">
        <div className="min-w-56 flex-1">
          <Label htmlFor="redeem-code">{t('redeem.label')}</Label>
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
        <Button type="submit" loading={isLoading} className="mt-[1.625rem]">
          <KeyRound aria-hidden="true" />
          {t('redeem.submit')}
        </Button>
      </div>
      <FieldError id="redeem-error">{fieldError || serverMessage}</FieldError>
    </form>
  )
}
