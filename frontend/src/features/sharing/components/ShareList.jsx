import { useState } from 'react'
import { Share2, ShieldOff } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { toastAdded } from '@/app/store/uiSlice'
import { formatDateTime, formatRelative } from '@/lib/date/format'
import { useGetSharesQuery, useRevokeShareMutation } from '../sharingApi'

function ShareCard({ share, onRevoke }) {
  const { t, i18n } = useTranslation('sharing')
  const lang = i18n.language
  const when =
    share.status === 'active'
      ? t('list.expiresIn', { when: formatRelative(share.expiresAt, lang) })
      : share.status === 'revoked'
        ? t('list.revokedOn', { date: formatDateTime(share.revokedAt, lang) })
        : t('list.expiredOn', { date: formatDateTime(share.expiresAt, lang) })
  return (
    <li className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-figure text-body font-semibold text-ink">
          {share.code ?? t('qr.label')}
        </p>
        <StatusBadge status={share.status} />
      </div>
      <p className="mt-1 text-small text-muted">{when}</p>
      <p className="mt-3 text-body text-small">
        {share.documents.map((d) => d.title).join(', ')}
        {share.includeTimeline && ` · ${t('list.withFlags')}`}
      </p>
      <p className="mt-1 text-small text-muted">
        {share.viewers.length
          ? t('list.openedBy', { names: share.viewers.join(', ') })
          : t('list.notOpened')}
      </p>
      {share.status === 'active' && (
        <Button variant="danger" size="sm" className="mt-4" onClick={() => onRevoke(share)}>
          <ShieldOff aria-hidden="true" />
          {t('list.revoke')}
        </Button>
      )}
    </li>
  )
}

export function ShareList() {
  const { t } = useTranslation('sharing')
  const dispatch = useDispatch()
  const { data, isLoading, isError, refetch } = useGetSharesQuery()
  const [revoke, { isLoading: revoking }] = useRevokeShareMutation()
  const [target, setTarget] = useState(null)

  const confirm = async () => {
    try {
      await revoke(target.id).unwrap()
      dispatch(toastAdded({ title: t('revoke.done'), tone: 'success' }))
    } catch {
      dispatch(toastAdded({ title: t('revoke.failed'), tone: 'error' }))
    }
    setTarget(null)
  }

  if (isLoading) return <Skeleton className="h-40 w-full" aria-busy="true" />
  if (isError) return <ErrorState onRetry={refetch} />
  if (data.length === 0)
    return (
      <EmptyState icon={Share2} title={t('list.emptyTitle')} description={t('list.emptyBody')} />
    )

  return (
    <>
      <ul className="space-y-3">
        {data.map((s) => (
          <ShareCard key={s.id} share={s} onRevoke={setTarget} />
        ))}
      </ul>
      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('revoke.title')}</DialogTitle>
            <DialogDescription>
              {t('revoke.body', { code: target?.code ?? t('qr.label') })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setTarget(null)}>
              {t('revoke.cancel')}
            </Button>
            <Button variant="danger" loading={revoking} onClick={confirm}>
              {t('revoke.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
