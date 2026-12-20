import { useState } from 'react'
import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/clinic/PageHeader'
import { QueryBoundary } from '@/components/clinic/QueryBoundary'
import { EmptyState } from '@/components/feedback/EmptyState'
import { useGetAuditQuery } from '@/features/doctor/doctorApi'
import { Field, Select } from '@/features/profile/components/fields'
import { formatDateTime } from '@/lib/date/format'

const TYPES = [
  'recordOpened',
  'documentAccessed',
  'consultationCreated',
  'consultationFinalised',
  'consultationAmended',
  'prescriptionDrafted',
  'prescriptionFinalised',
  'prescriptionSigned',
  'prescriptionCancelled',
  'prescriptionSuperseded',
  'labOrderDrafted',
  'labOrderIssued',
  'labOrderCompleted',
  'labOrderCancelled',
  'followUpCreated',
  'followUpCompleted',
  'followUpCancelled',
  'documentGenerated',
]

export default function AuditPage() {
  const { t, i18n } = useTranslation('clinic')
  const [type, setType] = useState('')
  const query = useGetAuditQuery(type ? { type } : undefined, { refetchOnMountOrArgChange: true })
  return (
    <div>
      <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} />
      <Field id="audit-type" label={t('audit.filter')} className="mt-5 max-w-xs">
        <Select id="audit-type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">{t('filters.all')}</option>
          {TYPES.map((x) => (
            <option key={x} value={x}>
              {t(`audit.types.${x}`)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="mt-4">
        <QueryBoundary
          query={query}
          empty={
            <EmptyState
              icon={History}
              title={t('audit.emptyTitle')}
              description={t('audit.empty')}
            />
          }
        >
          {(rows) => (
            <div className="overflow-x-auto rounded-xl border border-line bg-surface">
              <table className="w-full min-w-[40rem] text-left text-small">
                <caption className="sr-only">{t('audit.title')}</caption>
                <thead className="border-b border-line bg-subtle text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      {t('audit.when')}
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      {t('audit.what')}
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      {t('fields.patient')}
                    </th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">
                      {t('audit.detail')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <time dateTime={a.at}>{formatDateTime(a.at, i18n.language)}</time>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-ink">
                        {t(`audit.types.${a.type}`)}
                      </td>
                      <td className="px-4 py-2.5">{a.patientName}</td>
                      <td className="px-4 py-2.5 text-muted">{a.label ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryBoundary>
      </div>
      <p className="mt-4 text-caption text-muted">{t('audit.appendOnly')}</p>
    </div>
  )
}
