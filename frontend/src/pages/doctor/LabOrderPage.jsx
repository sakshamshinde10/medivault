import { useState } from 'react'
import { ArrowLeft, Printer, Send } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ApiErrorNotice } from '@/components/clinic/ApiErrorNotice'
import { PrintBrand } from '@/components/clinic/PrintBrand'
import { ErrorState } from '@/components/feedback/ErrorState'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useGetDoctorProfileQuery, useGetOverviewQuery } from '@/features/doctor/doctorApi'
import { useNotify } from '@/features/doctor/hooks/useNotify'
import {
  useCancelLabOrderMutation,
  useCompleteLabOrderMutation,
  useGetLabOrderQuery,
  useIssueLabOrderMutation,
} from '@/features/labOrders/labOrdersApi'
import { Field, Select } from '@/features/profile/components/fields'
import { formatDate, formatDateTime } from '@/lib/date/format'

export default function LabOrderPage() {
  const { id } = useParams()
  const { t, i18n } = useTranslation('clinic')
  const { t: td } = useTranslation('documents')
  const lang = i18n.language
  const notify = useNotify()
  const [docId, setDocId] = useState('')
  const { data: order, isLoading, isError, refetch } = useGetLabOrderQuery(id)
  const { data: doctor } = useGetDoctorProfileQuery()
  const needsResults = order?.status === 'issued'
  const overview = useGetOverviewQuery(order?.shareId, { skip: !needsResults })
  const [issue, s1] = useIssueLabOrderMutation()
  const [complete, s2] = useCompleteLabOrderMutation()
  const [cancel, s3] = useCancelLabOrderMutation()
  const error = s1.error ?? s2.error ?? s3.error

  if (isLoading) return <Skeleton className="h-96 w-full" aria-busy="true" />
  if (isError) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <ErrorState onRetry={refetch} />
      </div>
    )
  }
  const reports = (overview.data?.documents ?? []).filter((d) => d.type === 'bloodReport')
  const run = (fn, msg) => async () => {
    try {
      await fn()
      notify(msg)
    } catch {
      /* shown below */
    }
  }

  return (
    <div>
      <Link
        to="/doctor/lab-orders"
        className="inline-flex min-h-11 items-center gap-1.5 text-small font-semibold text-teal-700 hover:underline print:hidden"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {t('labOrders.back')}
      </Link>
      <header className="mt-1 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-h1">{order.number}</h1>
          <p className="mt-1 text-body-lg text-muted">{order.patientName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClinicStatusBadge status={order.status} />
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer aria-hidden="true" />
            {t('actions.printPdf')}
          </Button>
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <article className="print-sheet rounded-xl border border-line bg-white p-5 md:p-8">
          <PrintBrand title={t('labOrders.sheetTitle')} number={order.number} doctor={doctor} />
          <div className="mt-4 grid gap-4 text-small sm:grid-cols-2">
            <div>
              <h2 className="text-eyebrow text-muted">{t('prescriptions.doctor')}</h2>
              <p className="mt-1 text-body font-semibold">{order.doctorName}</p>
              {doctor?.registrationNumber && (
                <p>{t('prescriptions.regNo', { no: doctor.registrationNumber })}</p>
              )}
            </div>
            <div>
              <h2 className="text-eyebrow text-muted">{t('prescriptions.patient')}</h2>
              <p className="mt-1 text-body font-semibold">{order.patientName}</p>
              <p>
                {t('prescriptions.date', {
                  date: formatDate(order.issuedAt ?? order.createdAt, lang),
                })}
              </p>
            </div>
          </div>
          {order.status === 'draft' && (
            <p className="mt-4 font-semibold text-warning-fg">{t('labOrders.draftMark')}</p>
          )}
          {order.status === 'cancelled' && (
            <p className="mt-4 font-semibold text-conflict-fg">{t('labOrders.cancelledMark')}</p>
          )}
          <p className="mt-4 text-body">
            <span className="font-semibold">{t('labOrders.urgency')}: </span>
            {t(`labOrders.${order.urgency}`)}
          </p>
          <table className="mt-3 w-full border-collapse text-left text-small">
            <caption className="sr-only">{t('labOrders.tests')}</caption>
            <thead>
              <tr className="border-b-2 border-navy-900 text-muted">
                <th scope="col" className="py-2 pr-2">
                  #
                </th>
                <th scope="col" className="py-2 pr-2">
                  {t('labOrders.testColumn')}
                </th>
                <th scope="col" className="py-2">
                  {t('labOrders.testNote')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {order.tests.map((x, i) => (
                <tr key={x.id ?? i}>
                  <td className="py-2 pr-2">{i + 1}</td>
                  <td className="py-2 pr-2 font-semibold">{x.name}</td>
                  <td className="py-2">{x.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {order.clinicalNote && (
            <p className="mt-4 text-body">
              <span className="font-semibold">{t('labOrders.clinicalNote')}: </span>
              {order.clinicalNote}
            </p>
          )}

          {order.status === 'completed' && (
            <section className="mt-6" aria-label={t('labOrders.results')}>
              <h2 className="text-h4">{t('labOrders.results')}</h2>
              <p className="text-small text-muted">
                {t('labOrders.resultsFrom', { title: order.resultDocumentTitle })}
              </p>
              <table className="mt-2 w-full border-collapse text-left text-small">
                <thead>
                  <tr className="border-b border-line text-muted">
                    <th scope="col" className="py-1.5 pr-2">
                      {t('labs.value')}
                    </th>
                    <th scope="col" className="py-1.5 pr-2">
                      {t('labs.date')}
                    </th>
                    <th scope="col" className="py-1.5">
                      {t('labs.reference')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {order.results.map((r) => (
                    <tr key={r.key}>
                      <td className="py-2 pr-2 font-semibold">
                        {td(`fields.${r.key}`)}: {r.value} {r.unit}
                        {!r.verified && (
                          <span className="ml-1 font-normal text-warning-fg">
                            {t('labs.unverified')}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-2">{formatDate(r.date, lang)}</td>
                      <td className="py-2">{r.reference || t('labs.noReference')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <p className="mt-8 text-caption text-muted">{t('labOrders.disclaimer')}</p>
        </article>

        <aside className="space-y-4 print:hidden">
          <ApiErrorNotice error={error} />
          {order.status === 'draft' && (
            <Button
              className="w-full"
              loading={s1.isLoading}
              onClick={run(() => issue(id).unwrap(), t('labOrders.issuedToast'))}
            >
              <Send aria-hidden="true" />
              {t('labOrders.issue')}
            </Button>
          )}
          {needsResults && (
            <div className="rounded-xl border border-line bg-surface p-4">
              <h2 className="text-h4">{t('labOrders.attach')}</h2>
              <p className="mt-1 text-small text-muted">{t('labOrders.attachNote')}</p>
              {reports.length === 0 ? (
                <p className="mt-3 text-small text-muted">{t('labOrders.noReports')}</p>
              ) : (
                <>
                  <Field id="lab-report" required label={t('labOrders.report')} className="mt-3">
                    <Select
                      id="lab-report"
                      value={docId}
                      onChange={(e) => setDocId(e.target.value)}
                    >
                      <option value="">{t('labOrders.chooseReport')}</option>
                      {reports.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title} · {formatDate(d.date, lang)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Button
                    className="mt-3 w-full"
                    disabled={!docId}
                    loading={s2.isLoading}
                    onClick={run(
                      () => complete({ id, documentId: docId }).unwrap(),
                      t('labOrders.completedToast'),
                    )}
                  >
                    {t('labOrders.attachButton')}
                  </Button>
                </>
              )}
            </div>
          )}
          {['draft', 'issued'].includes(order.status) && (
            <Button
              variant="danger"
              className="w-full"
              loading={s3.isLoading}
              onClick={run(() => cancel(id).unwrap(), t('labOrders.cancelledToast'))}
            >
              {t('labOrders.cancel')}
            </Button>
          )}
          <p className="text-caption text-muted">
            {order.issuedAt &&
              t('labOrders.issuedAt', { date: formatDateTime(order.issuedAt, lang) })}
          </p>
        </aside>
      </div>
    </div>
  )
}
