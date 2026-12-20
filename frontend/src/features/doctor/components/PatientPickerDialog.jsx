import { Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatDateTime } from '@/lib/date/format'
import { useGetDoctorSharesQuery } from '../doctorApi'

/** Chooses which patient's shared record an action applies to. Only active shares qualify. */
export function PatientPickerDialog({ open, onOpenChange, title, onPick }) {
  const { t, i18n } = useTranslation('clinic')
  const { data, isLoading } = useGetDoctorSharesQuery(undefined, { skip: !open })
  const active = (data ?? []).filter((s) => s.status === 'active')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('picker.intro')}</DialogDescription>
        </DialogHeader>
        {isLoading && <Skeleton className="h-24 w-full" aria-busy="true" />}
        {!isLoading && active.length === 0 && (
          <div className="rounded-md border border-line bg-subtle p-4 text-body">
            <p>{t('picker.none')}</p>
            <Link
              to="/doctor/patients"
              onClick={() => onOpenChange(false)}
              className="mt-2 inline-flex min-h-11 items-center font-semibold text-teal-700 hover:underline"
            >
              {t('picker.openPatients')}
            </Link>
          </div>
        )}
        <ul className="space-y-2">
          {active.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onPick(s.id)
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-md border border-line px-4 py-3 text-left hover:border-teal-600 hover:bg-teal-50"
              >
                <Users className="size-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-body font-semibold text-ink">{s.patientName}</span>
                  <span className="block text-small text-muted">
                    {t('picker.until', { date: formatDateTime(s.expiresAt, i18n.language) })}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
