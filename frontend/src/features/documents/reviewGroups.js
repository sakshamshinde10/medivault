/** Extracted values grouped the way a patient thinks about them. Unknown keys fall under "medical". */
export const GROUPS = [
  { id: 'details', keys: ['prescriber', 'reportDate', 'prescriptionDate', 'dischargeDate'] },
  {
    id: 'medical',
    keys: [
      'diagnosis',
      'modality',
      'bodyPart',
      'notes',
      'medication',
      'dose',
      'dosage',
      'frequency',
      'duration',
      'instructions',
      'followUp',
    ],
  },
  { id: 'results', keys: ['hemoglobin', 'wbc', 'platelets'] },
]

export function groupFields(fields) {
  const groups = GROUPS.map((g) => ({ ...g, fields: [] }))
  for (const f of fields) {
    const group = groups.find((g) => g.keys.includes(f.key)) ?? groups[1]
    group.fields.push(f)
  }
  return groups.filter((g) => g.id === 'details' || g.fields.length > 0)
}

/** A value worth a second look: low confidence, or not found in the original text. */
export const isUncertain = (f) =>
  f.state === 'extracted' && f.value !== null && (f.confidence < 0.7 || f.line < 0)
