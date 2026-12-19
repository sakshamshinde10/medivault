import { useState } from 'react'
import { FileUp, History } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ConflictCard } from '@/features/health/components/ConflictCard'
import { ConflictDialog } from '@/features/health/components/ConflictDialog'
import { LabTrends } from '@/features/health/components/LabTrends'
import { TimelineList } from '@/features/health/components/TimelineList'
import {
  useGetLabsQuery,
  useGetTimelineQuery,
  useUpdateConflictMutation,
} from '@/features/health/healthApi'

export default function TimelinePage() {
  const { t } = useTranslation('timeline')
  const dispatch = useDispatch()
  const timeline = useGetTimelineQuery()
  const labs = useGetLabsQuery()
  const [updateConflict, { isLoading: saving }] = useUpdateConflictMutation()
  const [dialog, setDialog] = useState(null) // { conflictId, mode }

  const { data, isLoading, isError, refetch } = timeline
  const docTitles = Object.fromEntries((data?.events ?? []).map((e) => [e.documentId, e.title]))
  const open = (data?.conflicts ?? []).filter((c) => c.status === 'open')
  const settled = (data?.conflicts ?? []).filter((c) => c.status !== 'open')
  const activeConflict = data?.conflicts.find((c) => c.id === dialog?.conflictId)

  const save = (conflictId, body, successKey) =>
    updateConflict({ conflictId, ...body })
      .unwrap()
      .then(() => dispatch(toastAdded({ tone: 'success', title: t(successKey) })))
      .catch(() => dispatch(toastAdded({ tone: 'error', title: t('saveFailed') })))

  const cardProps = (conflict) => ({
    conflict,
    docTitles,
    onResolve: () => setDialog({ conflictId: conflict.id, mode: 'resolve' }),
    onDismiss: () => setDialog({ conflictId: conflict.id, mode: 'dismiss' }),
    onReopen: () => save(conflict.id, { action: 'reopen' }, 'toast.reopened'),
  })

  return (
    <div>
      <header>
        <h1 className="text-h1">{t('heading')}</h1>
        <p className="mt-1 max-w-2xl text-body-lg text-muted">{t('subtitle')}</p>
      </header>

      <div className="mt-8">
        {isLoading && (
          <div className="grid gap-8 xl:grid-cols-[1.2fr_1fr]" aria-busy="true">
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-96 w-full" />
          </div>
        )}
        {isError && (
          <Card>
            <ErrorState onRetry={refetch} />
          </Card>
        )}
        {data && data.events.length === 0 && (
          <Card>
            <EmptyState
              icon={History}
              title={t('empty.title')}
              description={t('empty.body')}
              action={
                <Button asChild>
                  <Link to="/app/documents">
                    <FileUp aria-hidden="true" />
                    {t('empty.action')}
                  </Link>
                </Button>
              }
            />
          </Card>
        )}

        {data && data.events.length > 0 && (
          <div className="grid items-start gap-10 xl:grid-cols-[1.2fr_1fr]">
            <div className="space-y-10">
              {open.length > 0 && (
                <section aria-labelledby="flags-title">
                  <h2 id="flags-title" className="text-h4">
                    {t('flags.title')}
                  </h2>
                  <p className="mt-0.5 text-small text-muted">{t('flags.note')}</p>
                  <div className="mt-3 space-y-3">
                    {open.map((c) => (
                      <ConflictCard key={c.id} {...cardProps(c)} />
                    ))}
                  </div>
                </section>
              )}

              <section aria-labelledby="timeline-title">
                <h2 id="timeline-title" className="text-h4">
                  {t('events.title')}
                </h2>
                <TimelineList events={data.events} gaps={data.gaps} />
              </section>

              {settled.length > 0 && (
                <section aria-labelledby="settled-title">
                  <h2 id="settled-title" className="text-h4">
                    {t('flags.settledTitle')}
                  </h2>
                  <div className="mt-3 space-y-3">
                    {settled.map((c) => (
                      <ConflictCard key={c.id} {...cardProps(c)} />
                    ))}
                  </div>
                </section>
              )}
            </div>

            <div className="xl:sticky xl:top-24">
              {labs.isLoading && <Skeleton className="h-96 w-full" />}
              {labs.isError && (
                <Card>
                  <ErrorState onRetry={labs.refetch} />
                </Card>
              )}
              {labs.data && labs.data.length > 0 && <LabTrends labs={labs.data} />}
            </div>
          </div>
        )}
      </div>

      {activeConflict && (
        <ConflictDialog
          conflict={activeConflict}
          mode={dialog.mode}
          docTitles={docTitles}
          busy={saving}
          onClose={() => setDialog(null)}
          onSubmit={(values) =>
            save(
              activeConflict.id,
              { action: dialog.mode, choice: values.choice, note: values.note },
              dialog.mode === 'resolve' ? 'toast.resolved' : 'toast.dismissed',
            ).then(() => setDialog(null))
          }
        />
      )}
    </div>
  )
}
