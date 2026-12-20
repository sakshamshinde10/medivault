import { LogoMark } from '@/components/shared/Logo'

/** Letterhead for every printable document: MediVault mark, document title, issuing doctor. */
export function PrintBrand({ title, number, doctor }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy-900 pb-4">
      <div className="flex items-center gap-3">
        <LogoMark />
        <div>
          <p className="font-display text-xl font-bold text-navy-900">MediVault</p>
          <p className="text-caption text-muted">{doctor?.clinicName || doctor?.specialty}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-h4 text-navy-900">{title}</p>
        {number && <p className="text-small text-muted">{number}</p>}
      </div>
    </div>
  )
}
