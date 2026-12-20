import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { Card, CardContent } from '@/components/ui/card'
import { useGetConsultationsQuery } from '@/features/consultations/consultationsApi'
import { useGetFollowUpsQuery } from '@/features/followUps/followUpsApi'
import { useGetLabOrdersQuery } from '@/features/labOrders/labOrdersApi'
import { useGetPrescriptionsQuery } from '@/features/prescriptions/prescriptionsApi'
import { formatDate } from '@/lib/date/format'

function Group({ title, items, empty }) {
  return (
    <Card>
      <CardContent>
        <h3 className="text-h4">{title}</h3>
        {items.length === 0 ? (
          <p className="mt-2 text-body text-muted">{empty}</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {items.map((i) => (
              <li key={i.id}>
                {i.to ? (
                  <Link
                    to={i.to}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2 hover:text-teal-700"
                  >
                    <span className="min-w-0">
                      <span className="block text-body font-semibold">{i.title}</span>
                      <span className="block text-small text-muted">{i.meta}</span>
                    </span>
                    <ClinicStatusBadge status={i.status} />
                  </Link>
                ) : (
                  <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block text-body font-semibold">{i.title}</span>
                      <span className="block text-small text-muted">{i.meta}</span>
                    </span>
                    <ClinicStatusBadge status={i.status} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

/** Everything this doctor has written for this one patient. Kept apart from the patient's own records. */
export function PatientRecords({ patientId }) {
  const { t, i18n } = useTranslation('clinic')
  const lang = i18n.language
  const params = { patientId }
  const { data: consults = [] } = useGetConsultationsQuery(params)
  const { data: rxs = [] } = useGetPrescriptionsQuery(params)
  const { data: labs = [] } = useGetLabOrdersQuery(params)
  const { data: fups = [] } = useGetFollowUpsQuery(params)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Group
        title={t('nav.consultations')}
        empty={t('records.none')}
        items={consults.map((c) => ({
          id: c.id,
          to: `/doctor/consultations/${c.id}`,
          title: formatDate(c.visitDate, lang),
          meta: c.complaint || t('consultations.noComplaint'),
          status: c.status,
        }))}
      />
      <Group
        title={t('nav.prescriptions')}
        empty={t('records.none')}
        items={rxs.map((r) => ({
          id: r.id,
          to: `/doctor/prescriptions/${r.id}`,
          title: r.number,
          meta: r.diagnosis || t('prescriptions.noDiagnosis'),
          status: r.status,
        }))}
      />
      <Group
        title={t('nav.labOrders')}
        empty={t('records.none')}
        items={labs.map((l) => ({
          id: l.id,
          to: `/doctor/lab-orders/${l.id}`,
          title: l.number,
          meta: l.tests.map((x) => x.name).join(', '),
          status: l.status,
        }))}
      />
      <Group
        title={t('nav.followUps')}
        empty={t('records.none')}
        items={fups.map((f) => ({
          id: f.id,
          title: formatDate(f.dueDate, lang),
          meta: f.reason,
          status: f.status,
        }))}
      />
    </div>
  )
}
