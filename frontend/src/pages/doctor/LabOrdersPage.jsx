import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { LabOrderDialog } from '@/features/labOrders/LabOrderDialog'
import { useGetLabOrdersQuery } from '@/features/labOrders/labOrdersApi'
import { formatDate } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const FILTERS = ['all', 'draft', 'issued', 'completed', 'cancelled']

export default function LabOrdersPage() {
  const { t, i18n } = useTranslation('clinic')
  const [params, setParams] = useSearchParams()
  const preset = params.get('new')
  const [open, setOpen] = useState(Boolean(preset))
  const [status, setStatus] = useState('all')
  const query = useGetLabOrdersQuery(undefined, { refetchOnMountOrArgChange: true })

  const close = (o) => {
    setOpen(o)
    if (!o && preset) setParams({}, { replace: true })
  }

  return (
    <div>
      <PageHeader
        title={t('labOrders.title')}
        subtitle={t('labOrders.subtitle')}
        actions={
          <Button onClick={() => setOpen(true)}>
            <FlaskConical aria-hidden="true" />
            {t('labOrders.new')}
          </Button>
        }
      />
      <div role="group" aria-label={t('labOrders.filter')} className="mt-5 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={status === f}
            onClick={() => setStatus(f)}
            className={cn(
              'min-h-11 rounded-full border px-4 text-small font-semibold md:min-h-9',
              status === f
                ? 'border-teal-600 bg-teal-50 text-teal-800'
                : 'border-line bg-surface text-body hover:bg-subtle',
            )}
          >
            {f === 'all' ? t('filters.all') : t(`status.${f}`)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <QueryBoundary
          query={query}
          empty={
            <EmptyState
              icon={FlaskConical}
              title={t('labOrders.emptyTitle')}
              description={t('labOrders.emptyBody')}
            />
          }
        >
          {(items) => {
            const shown = items.filter((o) => status === 'all' || o.status === status)
            return shown.length === 0 ? (
              <p className="rounded-xl border border-line bg-surface p-6 text-body text-muted">
                {t('filters.noMatch')}
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {shown.map((o) => (
                  <li key={o.id}>
                    <Link
                      to={`/doctor/lab-orders/${o.id}`}
                      className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-subtle"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-semibold text-ink">
                          {o.number} · {o.patientName}
                        </span>
                        <span className="block truncate text-small text-muted">
                          {o.tests.map((x) => x.name).join(', ')} ·{' '}
                          {formatDate(o.createdAt, i18n.language)}
                        </span>
                      </span>
                      {o.urgency === 'urgent' && (
                        <Badge tone="warning">{t('labOrders.urgent')}</Badge>
                      )}
                      <ClinicStatusBadge status={o.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )
          }}
        </QueryBoundary>
      </div>
      <LabOrderDialog
        open={open}
        onOpenChange={close}
        shareId={preset ?? undefined}
        consultationId={params.get('consultation') ?? undefined}
      />
    </div>
  )
}
