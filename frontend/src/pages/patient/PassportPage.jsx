import { useRef, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  FileUp,
  Printer,
  Scissors,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import {
  AllergiesSection,
  ConditionsSection,
  EmergencyContactSection,
  HistorySection,
  LabsSection,
  MedicationsSection,
  OtherHistorySection,
} from '@/features/health/components/PassportSections'
import { PatientIdentityCard } from '@/features/health/components/PatientIdentityCard'
import { PrintPassport } from '@/features/health/components/PrintPassport'
import { useGetPassportQuery } from '@/features/health/healthApi'
import { staggerIn } from '@/lib/animations/entrance'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { formatDateTime } from '@/lib/date/format'

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

/** Preserved dark navy-blue Health Passport hero section. */
function Identity({ data }) {
  const { t, i18n } = useTranslation('passport')
  const user = useSelector(selectUser)
  const [copied, setCopied] = useState(false)
  const patientCode = data.patient.patientCode ?? user?.patientCode
  const items = [...data.medications.flatMap((m) => m.doses), ...data.conditions]
  const verified = items.filter((i) => i.verified).length
  const pending = items.length - verified

  const copyId = async () => {
    if (!patientCode) return
    try {
      await navigator.clipboard.writeText(patientCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-label={t('heading')}
      className="relative overflow-hidden rounded-2xl bg-navy-900 text-white shadow-raised"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full border border-white/10"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 size-44 rounded-full border border-white/10"
      />
      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-5 p-6 md:p-8">
        <span
          aria-hidden="true"
          className="grid size-16 shrink-0 place-items-center rounded-2xl bg-teal-600 text-2xl font-bold tracking-tight text-white shadow-xs"
        >
          {initials(data.patient.name)}
        </span>
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-eyebrow !text-teal-200">{t('printTitle')}</p>
          <p className="mt-1 text-h2 leading-tight font-bold !text-white">{data.patient.name}</p>
          {patientCode && (
            <button
              type="button"
              onClick={copyId}
              title="Copy MediVault Patient ID"
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 py-1 font-mono text-small font-bold tracking-wider text-white transition-colors hover:bg-white/20"
            >
              <span>{patientCode}</span>
              {copied ? (
                <Check className="size-3.5 text-teal-200" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 opacity-80" aria-hidden="true" />
              )}
            </button>
          )}
          <p className="mt-2 text-small text-white/75">
            {t('updated', { date: formatDateTime(data.generatedAt, i18n.language) })}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2 text-caption font-semibold">
            <li className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
              <ShieldCheck className="size-3.5 text-teal-200" aria-hidden="true" />
              {t('summary.confirmed', { count: verified })}
            </li>
            {pending > 0 && (
              <li className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
                {t('summary.pending', { count: pending })}
              </li>
            )}
            {data.openFlags > 0 && (
              <li className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-1 text-amber-100">
                <AlertTriangle className="size-3.5" aria-hidden="true" />
                {t('openFlags', { count: data.openFlags })}
              </li>
            )}
          </ul>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            asChild
            variant="secondary"
            className="border-white/20 bg-white/10 text-white shadow-none hover:bg-white/20 hover:text-white"
          >
            <Link to="/app/share">
              <Share2 aria-hidden="true" />
              {t('share')}
            </Link>
          </Button>
          <Button
            onClick={() => window.print()}
            className="bg-white text-navy-900 hover:bg-teal-50"
          >
            <Printer aria-hidden="true" />
            {t('print')}
          </Button>
        </div>
      </div>
    </section>
  )
}

export default function PassportPage() {
  const { t } = useTranslation('passport')
  const user = useSelector(selectUser)
  const { data, isLoading, isError, refetch } = useGetPassportQuery()
  const ref = useRef(null)
  useGsapContext(ref, () => staggerIn(ref.current, '[data-block]'), [data?.generatedAt])

  const profile = data?.profile
  const hasDocs = data?.documentCount > 0
  const patientWithCode = data
    ? { ...data.patient, patientCode: data.patient.patientCode ?? user?.patientCode ?? null }
    : null

  return (
    <div ref={ref}>
      <div className="mx-auto max-w-6xl print:hidden">
        <h1 className="sr-only">{t('heading')}</h1>
        {isLoading && (
          <div className="space-y-6" aria-busy="true">
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-60 w-full rounded-2xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        )}
        {isError && (
          <div className="rounded-xl border border-line bg-surface">
            <ErrorState onRetry={refetch} />
          </div>
        )}

        {data && (
          <div className="space-y-6">
            {/* 1. Preserved Dark Navy Health Passport Hero */}
            <div data-block>
              <Identity data={data} />
            </div>

            {/* 2. Prominent Digital MediVault Patient Identity Card */}
            <div data-block>
              <PatientIdentityCard patient={patientWithCode} profile={profile} />
            </div>

            {/* Subtle prompt when no documents uploaded yet */}
            {!hasDocs && (
              <div
                data-block
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-teal-600/25 bg-teal-50/60 px-5 py-4"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-teal-600/15 text-teal-800">
                    <FileUp className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-body font-semibold text-navy-900">{t('empty.title')}</p>
                    <p className="text-small text-muted">{t('empty.body')}</p>
                  </div>
                </div>
                <Button asChild size="sm">
                  <Link to="/app/documents">
                    <Upload aria-hidden="true" />
                    {t('empty.action')}
                  </Link>
                </Button>
              </div>
            )}

            {/* 3. Allergies */}
            <div data-block>
              <AllergiesSection items={data.allergies ?? []} />
            </div>

            {/* 4. Medicines */}
            <div data-block>
              <MedicationsSection items={data.medications ?? []} />
            </div>

            {/* 5. Latest Laboratory Results */}
            <div data-block>
              <LabsSection items={data.labs ?? []} />
            </div>

            {/* 6. Medical Conditions & Diagnoses */}
            <div data-block>
              <ConditionsSection items={data.conditions ?? []} />
            </div>

            {/* 7. Previous Surgeries & 8. Hospitalisations */}
            <div data-block className="grid gap-6 md:grid-cols-2">
              <HistorySection
                id="p-surgeries"
                icon={Scissors}
                title={t('surgeries.title')}
                items={profile?.surgeries ?? []}
                none={t('surgeries.none')}
              />
              <HistorySection
                id="p-hospital"
                icon={Building2}
                title={t('hospitalisations.title')}
                items={profile?.hospitalisations ?? []}
                none={t('hospitalisations.none')}
              />
            </div>

            {/* 9. Emergency Contact */}
            <div data-block>
              <EmergencyContactSection profile={profile} />
            </div>

            {/* 10. Other Medical History */}
            <div data-block>
              <OtherHistorySection profile={profile} />
            </div>

            <p className="pb-2 text-caption text-muted">{t('disclaimer')}</p>
          </div>
        )}
      </div>

      {data && <PrintPassport data={{ ...data, patient: patientWithCode }} />}
    </div>
  )
}
