import { useMemo, useState } from 'react'
import { Download, FlaskConical, Pill, Printer, Search, Stethoscope } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useTranslation } from 'react-i18next'
import { apiUrl } from '@/app/store/baseQuery'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import {
  DiagnosisCard,
  MedicalCauseSection,
  MedicalDateBadge,
  PatientIdentityHeader,
  PrimaryDiagnosisBadge,
  SourceInformationBadge,
} from '@/components/medical/MedicalHighlights'
import { getTermContext } from '@/components/medical/medicalGlossary'
import { ClinicStatusBadge } from '@/components/shared/ClinicStatus'
import { PageHeader } from '@/components/shared/surfaces'
import { Button } from '@/components/ui/button'
import { ChronoSelect } from '@/components/ui/chrono-select'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import { useGetPatientPrescriptionsQuery } from '@/features/prescriptions/prescriptionsApi'
import { PrescriptionSheet } from '@/features/prescriptions/PrescriptionSheet'
import { formatDate } from '@/lib/date/format'

const PAGE_SIZE = 10

async function downloadPrescriptionPdf(token, rx) {
  const res = await fetch(`${apiUrl}/patient/prescriptions/${rx.id}/pdf`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: 'include',
  })
  if (!res.ok) throw new Error('pdf')
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = `prescription-${rx.number}.pdf`
  a.click()
  URL.revokeObjectURL(url)
}

export default function PatientPrescriptionsPage() {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const user = useSelector(selectUser)
  const token = useSelector((state) => state.auth.token)
  const { data = [], isLoading, isError, refetch } = useGetPatientPrescriptionsQuery()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [doctorFilter, setDoctorFilter] = useState('all')
  const [fromDate, setFromDate] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState(null)
  const [pdfError, setPdfError] = useState(false)

  const doctors = useMemo(
    () => [...new Set(data.map((r) => r.doctorName).filter(Boolean))],
    [data],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.filter((rx) => {
      if (statusFilter !== 'all' && rx.status !== statusFilter) return false
      if (doctorFilter !== 'all' && rx.doctorName !== doctorFilter) return false
      if (fromDate && (rx.signedAt ?? '').slice(0, 10) < fromDate) return false
      if (q) {
        const hay = [
          rx.number,
          rx.doctorName,
          rx.clinicName,
          rx.diagnosis,
          ...(rx.medicines ?? []).map((m) => m.name),
          ...(rx.laboratoryTests ?? []).map((lt) => lt.testName),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data, search, statusFilter, doctorFilter, fromDate])

  const shown = filtered.slice(0, visibleCount)

  const handleDownload = (rx) => {
    setPdfError(false)
    downloadPrescriptionPdf(token, rx).catch(() => setPdfError(true))
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Prescriptions"
        description="Official prescriptions issued directly by your doctors. Kept separate from uploaded AI-extracted documents."
      />

      {pdfError && (
        <p
          role="alert"
          className="rounded-md border border-conflict-line bg-conflict-bg px-4 py-3 text-small text-conflict-fg"
        >
          Could not download this prescription PDF. Please try again.
        </p>
      )}

      {/* Search & Filters */}
      <div className="grid gap-3 rounded-xl border border-line bg-surface p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search number, doctor, medicine…"
            aria-label="Search prescriptions"
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink md:h-10"
        >
          <option value="all">All statuses</option>
          <option value="signed">Signed</option>
          <option value="superseded">Superseded</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          value={doctorFilter}
          onChange={(e) => setDoctorFilter(e.target.value)}
          aria-label="Filter by doctor"
          className="h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink md:h-10"
        >
          <option value="all">All doctors</option>
          {doctors.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <ChronoSelect
          value={fromDate}
          onChange={setFromDate}
          placeholder="From issued date"
          aria-label="Issued on or after date"
        />
      </div>

      {/* List */}
      {isLoading && (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      )}
      {isError && (
        <Card>
          <ErrorState onRetry={refetch} />
        </Card>
      )}
      {!isLoading && !isError && filtered.length === 0 && (
        <Card>
          <EmptyState
            icon={Pill}
            title={data.length === 0 ? 'No doctor-issued prescriptions yet' : 'No matching prescriptions'}
            description={
              data.length === 0
                ? 'When a doctor signs a prescription for your MediVault Patient ID, it will appear here automatically.'
                : 'Try clearing or adjusting your search filters.'
            }
          />
        </Card>
      )}

      {shown.length > 0 && (
        <ul className="space-y-3">
          {shown.map((rx) => (
            <li
              key={rx.id}
              className="rounded-xl border border-line bg-surface p-5 shadow-card transition-colors hover:border-teal-600/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-body font-bold text-navy-900">{rx.number}</span>
                    <SourceInformationBadge source="doctorEntered" />
                    <ClinicStatusBadge status={rx.status} />
                  </div>
                  <p className="mt-1.5 text-body font-semibold text-navy-900">
                    {rx.doctorName}
                    {rx.clinicName && (
                      <span className="font-normal text-muted"> · {rx.clinicName}</span>
                    )}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <MedicalDateBadge label="Issued" date={rx.signedAt} showRelative tone="teal" />
                    {rx.consultation?.visitDate && (
                      <MedicalDateBadge label="Consultation" date={rx.consultation.visitDate} />
                    )}
                    {rx.followUpDate && (
                      <MedicalDateBadge label="Follow-up" date={rx.followUpDate} tone="navy" />
                    )}
                    {rx.diagnosis && <PrimaryDiagnosisBadge diagnosis={rx.diagnosis} />}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-small text-body">
                    <span className="inline-flex items-center gap-1">
                      <Pill className="size-3.5 text-teal-700" aria-hidden="true" />
                      {rx.medicines?.length ?? 0} medicine(s)
                    </span>
                    {(rx.laboratoryTests?.length ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <FlaskConical className="size-3.5 text-teal-700" aria-hidden="true" />
                        {rx.laboratoryTests.length} lab test(s)
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" size="sm" onClick={() => setSelected(rx)}>
                    View details
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleDownload(rx)}>
                    <Download aria-hidden="true" />
                    PDF
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {filtered.length > shown.length && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}>
            Load more ({filtered.length - shown.length} remaining)
          </Button>
        </div>
      )}

      {/* Detail & Printable Sheet Modal */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-h-[90svh] max-w-3xl overflow-y-auto">
          {selected && (
            <>
              <DialogHeader className="print:hidden">
                <DialogTitle>{selected.number}</DialogTitle>
                <DialogDescription>
                  Issued by {selected.doctorName} on {formatDate(selected.signedAt, lang)}
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-wrap gap-2 print:hidden">
                <Button variant="secondary" size="sm" onClick={() => window.print()}>
                  <Printer aria-hidden="true" />
                  Print
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleDownload(selected)}>
                  <Download aria-hidden="true" />
                  Save PDF
                </Button>
              </div>

              <div className="space-y-4 print:hidden">
                <PatientIdentityHeader
                  name={user?.name}
                  patientCode={user?.patientCode}
                  dateLabel="Issued"
                  date={selected.signedAt}
                  primaryDiagnosis={selected.diagnosis}
                />
                {selected.diagnosis && (() => {
                  const ctx = getTermContext(selected.diagnosis)
                  return (
                    <>
                      <DiagnosisCard
                        diagnosis={selected.diagnosis}
                        simpleExplanation={ctx?.simpleExplanation}
                        date={selected.consultation?.visitDate ?? selected.signedAt}
                        dateLabel="Recorded on"
                        doctorName={selected.doctorName}
                        source="doctorEntered"
                      />
                      <MedicalCauseSection
                        condition={selected.diagnosis}
                        commonCauses={ctx?.commonCauses ?? []}
                        contributingFactors={ctx?.contributingFactors ?? []}
                        recordFindings={[
                          `Your prescription ${selected.number} (${formatDate(selected.signedAt, lang)}) lists ${selected.diagnosis}.`,
                        ]}
                        missingInfo={[
                          'The specific underlying cause has not been established in this prescription.',
                        ]}
                      />
                    </>
                  )
                })()}
              </div>

              <PrescriptionSheet
                rx={{
                  ...selected,
                  patientName: user?.name,
                  patientCode: user?.patientCode,
                  signedBy: selected.doctorName,
                }}
                doctor={{
                  name: selected.doctorName,
                  registrationNumber: selected.registrationNumber,
                  specialty: selected.specialty,
                  qualifications: selected.qualifications,
                  clinicName: selected.clinicName,
                  clinicAddress: selected.clinicAddress,
                }}
                patient={{
                  name: user?.name,
                  patientCode: user?.patientCode,
                }}
              />

              {selected.consultation && (
                <section className="rounded-lg border border-line bg-subtle/60 p-4 text-small print:hidden">
                  <h3 className="flex items-center gap-1.5 font-semibold text-ink">
                    <Stethoscope className="size-4 text-teal-700" aria-hidden="true" />
                    Associated Consultation Summary ({formatDate(selected.consultation.visitDate, lang)})
                  </h3>
                  {selected.consultation.complaint && (
                    <p className="mt-1">
                      <strong>Chief complaint:</strong> {selected.consultation.complaint}
                    </p>
                  )}
                  {selected.consultation.assessment && (
                    <p className="mt-1">
                      <strong>Assessment:</strong> {selected.consultation.assessment}
                    </p>
                  )}
                  {selected.consultation.plan && (
                    <p className="mt-1">
                      <strong>Plan:</strong> {selected.consultation.plan}
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
