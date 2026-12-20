import { useMemo, useRef, useState } from 'react'
import { CalendarOff, ChevronDown, FileUp, History, SearchX } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toastAdded } from '@/app/store/uiSlice'
import { staggerIn } from '@/lib/animations/entrance'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ConflictCard } from '@/features/health/components/ConflictCard'
import { ConflictDialog } from '@/features/health/components/ConflictDialog'
import { LabTrends } from '@/features/health/components/LabTrends'
import { RecordCard } from '@/features/health/components/RecordCard'
import { RecordModal } from '@/features/health/components/RecordModal'
import { TimelineFilters } from '@/features/health/components/TimelineFilters'
import {
  DEFAULT_FILTERS,
  filterEvents,
  groupByMonth,
  isFiltered,
} from '@/features/health/timelineFilters'
import { formatMonthYear } from '@/lib/date/format'
import {
  useGetLabsQuery,
  useGetTimelineQuery,
  useUpdateConflictMutation,
} from '@/features/health/healthApi'

function GapNote({ months, lang }) {
  const { t } = useTranslation('health')
  const names = months.map((m) => formatMonthYear(`${m}-15`, lang))
  let list
  try {
    list = new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(names)
  } catch {
    list = names.join(', ')
  }
  return (
    <li
      data-card
      className="col-span-full flex items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2 text-small text-muted"
    >
      <CalendarOff className="size-4 shrink-0 text-faint" aria-hidden="true" />
      {t('gap', { month: list })}
    </li>
  )
}

function LabPanel({ labs }) {
  const { t } = useTranslation('timeline')
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="labs-panel-title">
      <h2 id="labs-panel-title" className="sr-only">
        {t('labs.title')}
      </h2>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="labs-panel-body"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between rounded-xl border border-line bg-tint-blue px-4 py-3 text-left text-h4 shadow-card focus-visible:ring-4 focus-visible:ring-teal-600/25 focus-visible:outline-none"
      >
        {t('labs.title')}
        <ChevronDown
          className={`size-5 text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id="labs-panel-body" className="mt-3">
          <LabTrends labs={labs} />
        </div>
      )}
    </section>
  )
}

export default function TimelinePage() {
  const { t, i18n } = useTranslation('timeline')
  const lang = i18n.language
  const dispatch = useDispatch()
  const timeline = useGetTimelineQuery()
  const labs = useGetLabsQuery()
  const [updateConflict, { isLoading: saving }] = useUpdateConflictMutation()
  const [dialog, setDialog] = useState(null) // { conflictId, mode }
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS })
  const [selection, setSelection] = useState(null) // { event, opener }
  const [modalOpen, setModalOpen] = useState(false)

  const { data, isLoading, isError, refetch } = timeline
  const gridRef = useRef(null)

  const filtered = useMemo(() => filterEvents(data?.events ?? [], filters), [data, filters])
  const filtering = isFiltered(filters)
  const months = useMemo(() => {
    const groups = groupByMonth(filtered)
    if (filtering) return groups.map((g) => ({ ...g, kind: 'month' }))
    // With no filters, months without documents appear as neutral notes between the groups.
    const gaps = (data?.gaps ?? []).map((month) => ({ month, kind: 'gap', events: [] }))
    const sorted = [...groups.map((g) => ({ ...g, kind: 'month' })), ...gaps].sort((a, b) =>
      b.month.localeCompare(a.month),
    )
    // Consecutive empty months share one note.
    return sorted.reduce((out, g) => {
      const prev = out[out.length - 1]
      if (g.kind === 'gap' && prev?.kind === 'gap') prev.months.push(g.month)
      else out.push(g.kind === 'gap' ? { ...g, months: [g.month] } : g)
      return out
    }, [])
  }, [filtered, filtering, data])

  const filterKey = filtered.map((e) => e.id).join('|')
  useGsapContext(
    gridRef,
    () => gridRef.current && staggerIn(gridRef.current, '[data-card]', { y: 10, stagger: 0.035 }),
    [filterKey, Boolean(data)],
  )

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

  const openRecord = (event, opener) => {
    setSelection({ event, opener })
    setModalOpen(true)
  }

  return (
    <div>
      <header>
        <h1 className="text-h1">{t('heading')}</h1>
        <p className="mt-2 max-w-2xl text-body-lg text-muted">{t('subtitle')}</p>
      </header>

      <div className="mt-8">
        {isLoading && (
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-36 w-full" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-60 w-full" />
              ))}
            </div>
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
          <div className="space-y-8">
            {(open.length > 0 || (labs.data && labs.data.length > 0)) && (
              <div
                className={`grid items-start gap-6 ${open.length > 0 && labs.data?.length > 0 ? 'xl:grid-cols-2' : ''}`}
              >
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
                {labs.isError && (
                  <Card>
                    <ErrorState onRetry={labs.refetch} />
                  </Card>
                )}
                {labs.data && labs.data.length > 0 && (
                  <div className={open.length === 0 ? 'max-w-3xl' : undefined}>
                    <LabPanel labs={labs.data} />
                  </div>
                )}
              </div>
            )}

            <TimelineFilters
              filters={filters}
              onChange={setFilters}
              shown={filtered.length}
              total={data.events.length}
            />

            <section aria-labelledby="timeline-title" ref={gridRef}>
              <h2 id="timeline-title" className="sr-only">
                {t('events.title')}
              </h2>
              {filtered.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={SearchX}
                    title={t('filters.noMatchTitle')}
                    description={t('filters.noMatchBody')}
                    action={
                      <Button
                        variant="secondary"
                        onClick={() => setFilters({ ...DEFAULT_FILTERS })}
                      >
                        {t('filters.clear')}
                      </Button>
                    }
                  />
                </Card>
              ) : (
                <div className="space-y-8">
                  {months.map((group) =>
                    group.kind === 'gap' ? (
                      <ul key={`gap-${group.month}`} className="grid">
                        <GapNote months={group.months} lang={lang} />
                      </ul>
                    ) : (
                      <div key={group.month}>
                        <h3 className="flex items-center gap-3 text-eyebrow !text-navy-800">
                          {formatMonthYear(`${group.month}-15`, lang)}
                          <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-muted normal-case">
                            {group.events.length}
                          </span>
                          <span className="h-px flex-1 bg-line" aria-hidden="true" />
                        </h3>
                        <ul className="mt-3 grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                          {group.events.map((event) => (
                            <RecordCard key={event.id} event={event} onOpen={openRecord} />
                          ))}
                        </ul>
                      </div>
                    ),
                  )}
                </div>
              )}
            </section>

            {settled.length > 0 && (
              <section aria-labelledby="settled-title">
                <h2 id="settled-title" className="text-h4">
                  {t('flags.settledTitle')}
                </h2>
                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  {settled.map((c) => (
                    <ConflictCard key={c.id} {...cardProps(c)} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <RecordModal
        selection={selection}
        open={modalOpen}
        conflicts={data?.conflicts}
        docTitles={docTitles}
        onClose={() => setModalOpen(false)}
      />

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
