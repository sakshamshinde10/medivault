import { db } from '@/mocks/fixtures'
import { settleDocument } from '@/mocks/fixtures/documents'

/* Read-side views derived from the mock documents, shared by several endpoints. */

export const documentsOf = (patientId) =>
  (db.documentsByPatient[patientId] ?? [])
    .map((d) => settleDocument(d))
    .filter((d) => d.status !== 'processing')

export const conflictsOf = (patientId) => db.conflictsByPatient[patientId] ?? []

export const LABS = [
  { key: 'hemoglobin', reference: { low: 12, high: 16 } },
  { key: 'wbc', reference: { low: 4, high: 11 } },
  { key: 'platelets', reference: { low: 1.5, high: 4 } },
]

export const positionOf = (value, { low, high }) =>
  value < low ? 'below' : value > high ? 'above' : 'within'

const verified = (f) => f.state === 'confirmed' || f.state === 'edited'
const usable = (f) => f.state !== 'rejected' && f.value !== null

export function labSeries(documents) {
  return LABS.map(({ key, reference }) => {
    const readings = documents
      .flatMap((d) =>
        d.fields
          .filter((f) => f.key === key && usable(f) && Number.isFinite(Number(f.value)))
          .map((f) => ({
            date: d.date,
            value: Number(f.value),
            unit: f.unit,
            documentId: d.id,
            verified: verified(f),
          })),
      )
      .sort((a, b) => a.date.localeCompare(b.date))
    return { key, unit: readings[0]?.unit ?? null, reference, readings }
  }).filter((lab) => lab.readings.length > 0)
}

/** Medicines grouped by name, one entry per documented dose. Conflicts are carried, not hidden. */
export function medicationsFrom(documents, conflicts) {
  const byName = new Map()
  for (const d of documents) {
    const name = d.fields.find((f) => f.key === 'medication' && usable(f))
    const dose = d.fields.find((f) => f.key === 'dose' && usable(f))
    if (!name) continue
    const entry = byName.get(name.value) ?? { name: name.value, doses: [] }
    if (dose) {
      entry.doses.push({
        value: dose.value,
        date: d.date,
        documentId: d.id,
        title: d.title,
        verified: verified(name) && verified(dose),
      })
    }
    byName.set(name.value, entry)
  }
  return [...byName.values()].map((m) => {
    const conflict = conflicts.find((c) => c.kind === 'medicationDose' && c.subject === m.name)
    return {
      ...m,
      doses: m.doses.sort((a, b) => b.date.localeCompare(a.date)),
      conflict: conflict?.status === 'open',
      currentDocumentId: conflict?.status === 'resolved' ? conflict.choice : null,
    }
  })
}

export function conditionsFrom(documents) {
  return documents.flatMap((d) =>
    d.fields
      .filter((f) => f.key === 'diagnosis' && usable(f))
      .flatMap((f) =>
        f.value.split(';').map((name) => ({
          name: name.trim(),
          date: d.date,
          documentId: d.id,
          title: d.title,
          verified: verified(f),
        })),
      ),
  )
}
