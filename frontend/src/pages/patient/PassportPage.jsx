import { useRef, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  Printer,
  Scissors,
  Share2,
  ShieldCheck,
  ShieldPlus,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { EmptyState } from '@/components/feedback/EmptyState'
import { ErrorState } from '@/components/feedback/ErrorState'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { selectUser } from '@/features/auth/authSlice'
import {
  AllergiesSection,
  ConditionsSection,
  HistorySection,
  LabsSection,
  MedicationsSection,
} from '@/features/health/components/PassportSections'
import { PrintPassport } from '@/features/health/components/PrintPassport'
import { useGetPassportQuery } from '@/features/health/healthApi'
import { ProfileSummary } from '@/features/profile/components/ProfileSummary'
import { staggerIn } from '@/lib/animations/entrance'
import { useGsapContext } from '@/lib/animations/useGsapContext'
import { formatDateTime } from '@/lib/date/format'
import { cn } from '@/lib/utils/cn'

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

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
          className="grid size-16 shrink-0 place-items-center rounded-2xl bg-teal-600 text-2xl font-bold tracking-tight text-white"
        >
          {initials(data.patient.name)}
        </span>
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-eyebrow !text-teal-200">{t('printTitle')}</p>
          <p className="mt-1 text-h2 !text-white">{data.patient.name}</p>
          {patientCode && (
            <button
              type="button"
              onClick={copyId}
              title="Copy MediVault Patient ID"
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 py-1 font-mono text-small font-bold text-white transition-colors hover:bg-white/20"
            >
              <span>{patientCode}</span>
              {copied ? (
                <Check className="size-3.5 text-teal-200" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 opacity-80" aria-hidden="true" />
              )}
            </button>
          )}
          <p className="mt-1.5 text-small text-white/70">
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
  const { data, isLoading, isError, refetch } = useGetPassportQuery()
  const ref = useRef(null)
  useGsapContext(ref, () => staggerIn(ref.current, '[data-block]'), [data?.generatedAt])

  const profile = data?.profile
  const hasDocs = data?.documentCount > 0

  return (
    <div ref={ref}>
      <div className="print:hidden">
        <h1 className="sr-only">{t('heading')}</h1>
        {isLoading && <Skeleton className="h-96 w-full" aria-busy="true" />}
        {isError && (
          <div className="rounded-xl border border-line bg-surface">
            <ErrorState onRetry={refetch} />
          </div>
        )}

        {data && (
          <div className="space-y-6">
            <div data-block>
              <Identity data={data} />
            </div>

            <div className="grid items-start gap-6 xl:grid-cols-[22rem_1fr]">
              {profile && (
                <div data-block className="xl:sticky xl:top-24">
                  <ProfileSummary profile={profile} />
                </div>
              )}
              <div className={cn('space-y-6', !profile && 'xl:col-span-2')}>
                {!hasDocs && (
                  <div className="rounded-xl border border-line bg-surface">
                    <EmptyState
                      icon={ShieldPlus}
                      title={t('empty.title')}
                      description={t('empty.body')}
                      action={
                        <Button asChild>
                          <Link to="/app/documents">{t('empty.action')}</Link>
                        </Button>
                      }
                    />
                  </div>
                )}
                {hasDocs && (
                  <>
                    <div data-block>
                      <AllergiesSection items={data.allergies} />
                    </div>
                    <div data-block>
                      <MedicationsSection items={data.medications} />
                    </div>
                    <div data-block>
                      <LabsSection items={data.labs} />
                    </div>
                    <div data-block>
                      <ConditionsSection items={data.conditions} />
                    </div>
                  </>
                )}
                {profile && (
                  <div data-block className="grid gap-6 md:grid-cols-2">
                    <HistorySection
                      id="p-surgeries"
                      icon={Scissors}
                      title={t('surgeries.title')}
                      items={profile.surgeries}
                      none={t('surgeries.none')}
                    />
                    <HistorySection
                      id="p-hospital"
                      icon={Building2}
                      title={t('hospitalisations.title')}
                      items={profile.hospitalisations}
                      none={t('hospitalisations.none')}
                    />
                  </div>
                )}
                <p className="text-caption text-muted">{t('disclaimer')}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {data && <PrintPassport data={data} />}
    </div>
  )
}
