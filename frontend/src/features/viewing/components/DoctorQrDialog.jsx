import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useDoctorQrMutation, useCloseSessionMutation } from '../viewingApi'

export function DoctorQrDialog({ onClose, accept }) {
  const { t } = useTranslation('clinic')
  const [request] = useDoctorQrMutation()
  const [close] = useCloseSessionMutation()
  const [generation, refresh] = useState(0)
  const [qr, setQr] = useState(null)
  const [status, setStatus] = useState('starting')

  useEffect(() => {
    let stopped = false
    let id
    let timer
    let expiry
    const finish = (reason) => {
      stopped = true
      clearTimeout(timer)
      clearTimeout(expiry)
      if (id) request({ id, cancel: true })
      id = null
      if (reason) {
        setQr(null)
        setStatus(reason)
      }
    }
    const poll = async () => {
      if (stopped) return
      const { data, error } = await request({ id })
      if (stopped) {
        if (data?.session) close({ id: data.session.id, token: data.token })
        return
      }
      if (data?.session) {
        clearTimeout(expiry)
        id = null
        stopped = true
        await accept(data)
        return
      }
      if (data?.state === 'declined') return finish('declined')
      if (error && error.status < 500)
        return finish(error.data?.code === 'QR_EXPIRED' ? 'expired' : 'closed')
      setStatus(error ? 'offline' : 'waiting')
      timer = setTimeout(poll, error ? 4000 : 2000)
    }
    timer = setTimeout(async () => {
      const { data, error } = await request({})
      if (stopped) {
        if (data) request({ id: data.id, cancel: true })
        return
      }
      if (error) return finish(error.status === 429 ? 'limited' : 'failed')
      id = data.id
      setQr(data)
      setStatus('waiting')
      expiry = setTimeout(
        () => finish('expired'),
        Date.parse(data.expiresAt) - Date.parse(data.serverTime),
      )
      timer = setTimeout(poll, 2000)
    }, 0)
    return () => finish()
  }, [generation, request, accept, close])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[94dvh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{qr?.doctorName ?? t('scan.button')}</DialogTitle>
          <DialogDescription>{t('qr.instruction')}</DialogDescription>
        </DialogHeader>
        {qr && (
          <QRCodeSVG
            value={'medpass:doctor:' + qr.token}
            size={288}
            level="M"
            marginSize={4}
            className="mx-auto h-auto w-full max-w-72 rounded-xl border border-line"
            title={t('scan.button')}
          />
        )}
        <p role="status" className="rounded-lg bg-subtle p-3 text-center text-small font-semibold">
          {t('qr.' + status)}
        </p>
        <Button
          variant="secondary"
          disabled={status === 'starting'}
          onClick={() => {
            setQr(null)
            setStatus('starting')
            refresh((n) => n + 1)
          }}
        >
          <RefreshCw aria-hidden="true" />
          {t('qr.refresh')}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
