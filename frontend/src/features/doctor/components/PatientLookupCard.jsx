import { useState } from 'react'
import { CheckCircle2, Pill, Search, Stethoscope, UserRoundCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { FieldError, Input, Label } from '@/components/ui/input'
import { useLazyIdentifyPatientQuery } from '@/features/doctor/doctorApi'

/**
 * Finds a patient by their permanent MedPass Patient ID (MV-PAT-XXXXXXXX) to verify identity
 * and start a new consultation — even when no previous medical records exist.
 * Does NOT grant access to uploaded documents; those still require a QR/share code.
 */
export function PatientLookupCard({ compact = false }) {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [validationError, setValidationError] = useState(null)
  const [identify, { data, isFetching, error }] = useLazyIdentifyPatientQuery()

  const handleSubmit = (e) => {
    e.preventDefault()
    const clean = code.trim().toUpperCase()
    if (!/^MV-PAT-[A-Z2-9]{8}$/.test(clean)) {
      setValidationError('Enter a valid MedPass Patient ID (MV-PAT-XXXXXXXX).')
      return
    }
    setValidationError(null)
    identify(clean)
  }

  const serverError =
    error?.data?.message || (error ? 'No patient found with that MedPass Patient ID.' : null)

  return (
    <section
      aria-labelledby="patient-lookup-title"
      className={compact ? '' : 'rounded-xl border border-line bg-surface p-5 shadow-card md:p-6'}
    >
      {!compact && (
        <>
          <h2 id="patient-lookup-title" className="text-h4 text-ink">
            Start New Consultation by Patient ID
          </h2>
          <p className="mt-1 text-small text-muted">
            Identify a patient using their permanent MedPass ID. Previous records stay private
            unless shared with a QR or share code.
          </p>
        </>
      )}

      <form noValidate onSubmit={handleSubmit} className={compact ? '' : 'mt-4'}>
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-56 flex-1">
            <Label htmlFor="patient-id-lookup" required>
              MedPass Patient ID
            </Label>
            <Input
              id="patient-id-lookup"
              required
              value={code}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="MV-PAT-XXXXXXXX"
              className="text-figure uppercase"
              invalid={Boolean(validationError || serverError)}
              onChange={(e) => {
                setCode(e.target.value)
                setValidationError(null)
              }}
            />
          </div>
          <Button type="submit" variant="secondary" loading={isFetching} className="mt-[1.625rem]">
            <Search aria-hidden="true" />
            Find Patient
          </Button>
        </div>
        <FieldError id="patient-id-error">{validationError || serverError}</FieldError>
      </form>

      {data && !error && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success-line bg-success-bg/50 p-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-h4 font-bold text-navy-900">
              <UserRoundCheck className="size-4 text-success-fg" aria-hidden="true" />
              {data.name}
            </p>
            <p className="mt-1 inline-block rounded border border-navy-900/20 bg-navy-900/5 px-2 py-0.5 font-mono text-caption font-bold text-navy-900">
              {data.patientCode}
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-body text-small">
              <CheckCircle2 className="size-3.5 text-teal-700" aria-hidden="true" />
              {data.note}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() =>
                navigate(
                  `/doctor/consultations/new?patientCode=${encodeURIComponent(data.patientCode)}`,
                )
              }
            >
              <Stethoscope aria-hidden="true" />
              New Consultation
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                navigate(
                  `/doctor/prescriptions/new?patientCode=${encodeURIComponent(data.patientCode)}`,
                )
              }
            >
              <Pill aria-hidden="true" />
              New Prescription
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
