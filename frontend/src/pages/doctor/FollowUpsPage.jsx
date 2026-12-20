import { useState } from 'react'
import { CalendarClock, CalendarPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { Tabs } from '@/components/ui/tabs'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import { FollowUpDialog } from '@/features/followUps/FollowUpDialog'
import {
  useCancelFollowUpMutation,
  useCompleteFollowUpMutation,
  useGetFollowUpsQuery,
} from '@/features/followUps/followUpsApi'
import { formatDate } from '@/lib/date/format'

const GROUPS = {
  upcoming: (f) => f.status === 'upcoming',
  overdue: (f) => f.status === 'overdue',
  completed: (f) => f.status === 'completed',
  cancelled: (f) => f.status === 'cancelled',
}

export default function FollowUpsPage() {
  const { t, i18n } = useTranslation('clinic')
  const notify = useNotify()
  const [tab, setTab] = useState('upcoming')
  const [open, setOpen] = useState(false)
  const query = useGetFollowUpsQuery(undefined, { refetchOnMountOrArgChange: true })
  const [complete, c1] = useCompleteFollowUpMutation()
  const [cancel, c2] = useCancelFollowUpMutation()
  const tabs = Object.keys(GROUPS).map((id) => ({
    id,
    label: `${t(`status.${id}`)}${query.data ? ` (${query.data.filter(GROUPS[id]).length})` : ''}`,
  }))
  const act = (fn, id, msg) => async () => {
    try {
      await fn(id).unwrap()
      notify(msg)
    } catch {
      /* shown above */
    }
  }

  return (
    <div>
      <PageHeader
        title={t('followUps.title')}
        subtitle={t('followUps.subtitle')}
        actions={
          <Button onClick={() => setOpen(true)}>
            <CalendarPlus aria-hidden="true" />
            {t('followUps.new')}
          </Button>
        }
      />
      <p className="mt-3 text-small text-muted">{t('followUps.informational')}</p>
      <Tabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        label={t('followUps.title')}
        className="mt-5"
      />
      <div className="mt-4 space-y-3">
        <ApiErrorNotice error={c1.error ?? c2.error} />
        <QueryBoundary
          query={query}
          isEmpty={(d) => d.filter(GROUPS[tab]).length === 0}
          empty={
            <EmptyState
              icon={CalendarClock}
              title={t('followUps.emptyTitle')}
              description={t('followUps.emptyBody')}
            />
          }
        >
          {(items) => (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
              {items.filter(GROUPS[tab]).map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-semibold text-ink">{f.patientName}</p>
                    <p className="text-small text-muted">
                      {formatDate(f.dueDate, i18n.language)} · {f.reason}
                    </p>
                  </div>
                  <ClinicStatusBadge status={f.status} />
                  {['upcoming', 'overdue'].includes(f.status) && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={c1.isLoading}
                        onClick={act(complete, f.id, t('followUps.completedToast'))}
                      >
                        {t('followUps.markDone')}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={c2.isLoading}
                        onClick={act(cancel, f.id, t('followUps.cancelledToast'))}
                      >
                        {t('actions.cancel')}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </QueryBoundary>
      </div>
      <FollowUpDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}
