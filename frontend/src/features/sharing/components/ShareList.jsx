import { useEffect, useState } from 'react'
import { RotateCcw, Share2, ShieldOff } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Badge } from '@/components/ui/badge'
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
import { formatClock } from '@/features/viewing/useViewingSession'
import {
  useGetSharesQuery,
  useReactivateShareMutation,
  useRevokeShareMutation,
} from '../sharingApi'

function ShareCard({ share, clock, onRevoke, onReactivate }) {
  const { t, i18n } = useTranslation('sharing')
  const lang = i18n.language
  const recoverySeconds =
    Math.max(
      0,
      Math.ceil(
        (Math.min(Date.parse(share.recoveryExpiresAt), Date.parse(share.expiresAt)) - clock) / 1000,
      ),
    ) || 0
  const status = share.status === 'reactivated' && !recoverySeconds ? 'expired' : share.status
  const canReactivate = share.canReactivate && recoverySeconds > 0
  const sessionStatus =
    share.sessionStatus === 'active' && Date.parse(share.sessionExpiresAt) <= clock
      ? 'expired'
      : share.sessionStatus
  const when =
    status === 'active'
      ? t('list.expiresIn', { when: formatRelative(share.expiresAt, lang) })
      : status === 'revoked'
        ? t('list.revokedOn', { date: formatDateTime(share.revokedAt, lang) })
        : status === 'expired'
          ? t('list.expiredOn', {
              date: formatDateTime(
                share.reactivatedAt ? share.recoveryExpiresAt : share.expiresAt,
                lang,
              ),
            })
          : null
  return (
    <li className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-figure text-body font-semibold text-ink">
          {share.code ?? t('qr.label')}
        </p>
        {['consumed', 'reactivated'].includes(status) ? (
          <Badge tone={status === 'reactivated' ? 'info' : 'neutral'}>{t(`list.${status}`)}</Badge>
        ) : (
          <StatusBadge status={status} />
        )}
      </div>
      {when && <p className="mt-1 text-small text-muted">{when}</p>}
      <p className="mt-3 text-small text-ink">
        {share.documents.map((d) => d.title).join(', ')}
        {share.includeTimeline && ` · ${t('list.withFlags')}`}
      </p>
      <p className="mt-1 text-small text-muted">
        {share.doctorName
          ? t('list.usedBy', {
              name: share.doctorName,
              date: formatDateTime(share.redeemedAt, lang),
            })
          : share.viewers.length
            ? t('list.openedBy', { names: share.viewers.join(', ') })
            : t('list.notOpened')}
      </p>
      {share.recoveredAt && (
        <p className="mt-1 text-small text-muted">
          {t('list.recoveredOn', { date: formatDateTime(share.recoveredAt, lang) })}
        </p>
      )}
      {sessionStatus && (
        <p className="mt-1 text-small text-muted">
          {sessionStatus === 'active'
            ? t('list.sessionActive', { date: formatDateTime(share.sessionExpiresAt, lang) })
            : t('list.sessionEnded')}
        </p>
      )}
      {canReactivate && <p className="mt-2 text-small text-muted">{t('recovery.explanation')}</p>}
      {(canReactivate || status === 'reactivated') && (
        <p className="mt-1 text-small font-semibold text-ink" role="timer">
          {t(status === 'reactivated' ? 'recovery.redeemWithin' : 'recovery.availableFor', {
            time: formatClock(recoverySeconds),
          })}
        </p>
      )}
      {(canReactivate || share.canRevoke) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {canReactivate && (
            <Button variant="secondary" size="sm" onClick={() => onReactivate(share)}>
              <RotateCcw aria-hidden="true" />
              {t('recovery.button')}
            </Button>
          )}
          {share.canRevoke && (
            <Button variant="danger" size="sm" onClick={() => onRevoke(share)}>
              <ShieldOff aria-hidden="true" />
              {t('list.revoke')}
            </Button>
          )}
        </div>
      )}
    </li>
  )
}

export function ShareList() {
  const { t } = useTranslation('sharing')
  const dispatch = useDispatch()
  const { data, isLoading, isError, refetch, fulfilledTimeStamp } = useGetSharesQuery(undefined, {
    pollingInterval: 5000,
    skipPollingIfUnfocused: true,
  })
  const [revoke, { isLoading: revoking }] = useRevokeShareMutation()
  const [reactivate, { isLoading: reactivating }] = useReactivateShareMutation()
  const [target, setTarget] = useState(null)
  const [now, setNow] = useState(Date.now)
  const serverTime = Date.parse(data?.[0]?.serverTime)
  const clock = now + (Number.isFinite(serverTime) ? serverTime - fulfilledTimeStamp : 0)
  const isRecovery = target?.action === 'recovery'
  const busy = revoking || reactivating

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const confirm = async () => {
    const action = isRecovery ? reactivate : revoke
    const message = isRecovery ? 'recovery' : 'revoke'
    try {
      await action(target.share.id).unwrap()
      dispatch(toastAdded({ title: t(`${message}.done`), tone: 'success' }))
    } catch {
      dispatch(toastAdded({ title: t(`${message}.failed`), tone: 'error' }))
      refetch()
    }
    setTarget(null)
  }

  if (isLoading) return <Skeleton className="h-40 w-full" aria-busy="true" />
  if (isError && !data) return <ErrorState onRetry={refetch} />
  if (data.length === 0)
    return (
      <EmptyState icon={Share2} title={t('list.emptyTitle')} description={t('list.emptyBody')} />
    )

  return (
    <>
      <ul className="space-y-3">
        {data.map((s) => (
          <ShareCard
            key={s.id}
            share={s}
            clock={clock}
            onRevoke={(share) => setTarget({ action: 'revoke', share })}
            onReactivate={(share) => setTarget({ action: 'recovery', share })}
          />
        ))}
      </ul>
      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && !busy && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(isRecovery ? 'recovery.title' : 'revoke.title')}</DialogTitle>
            <DialogDescription>
              {isRecovery
                ? t('recovery.body', { name: target.share.doctorName })
                : t('revoke.body', { code: target?.share.code ?? t('qr.label') })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" disabled={busy} onClick={() => setTarget(null)}>
              {t(isRecovery ? 'recovery.cancel' : 'revoke.cancel')}
            </Button>
            <Button variant={isRecovery ? 'primary' : 'danger'} loading={busy} onClick={confirm}>
              {t(isRecovery ? 'recovery.button' : 'revoke.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
