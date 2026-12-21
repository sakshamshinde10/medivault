/*
 * What can be read from each kind of document. Field keys match the labels the frontend already
 * has (documents.json -> fields.*), so a new key here needs a label there.
 *
 * Layout order matters: '@meds' marks where repeated medication groups go. A medicine is always
 * stored as consecutive medication / dose / frequency fields, so later steps can pair them.
 */
export const DOCUMENT_TYPES = [
  'bloodReport',
  'prescription',
  'dischargeSummary',
  'imaging',
  'medicalRecord',
]

export const LAYOUT = {
  bloodReport: ['reportDate', 'hemoglobin', 'wbc', 'platelets'],
  prescription: ['prescriber', 'prescriptionDate', '@meds'],
  dischargeSummary: ['dischargeDate', 'diagnosis', '@meds', 'followUp'],
  imaging: ['reportDate', 'modality', 'bodyPart', 'notes'],
  medicalRecord: ['reportDate', 'diagnosis', 'notes', 'followUp'],
}

export const MED_FIELDS = {
  prescription: ['medication', 'dose', 'frequency'],
  dischargeSummary: ['medication', 'dose'],
}

export const ALLOWED_KEYS = Object.fromEntries(
  DOCUMENT_TYPES.map((t) => [
    t,
    new Set([...LAYOUT[t].filter((k) => k !== '@meds'), ...(MED_FIELDS[t] ?? [])]),
  ]),
)

export const DATE_KEYS = ['reportDate', 'prescriptionDate', 'dischargeDate']
export const NUMERIC_KEYS = ['hemoglobin', 'wbc', 'platelets']

export const DEFAULT_TITLE = {
  bloodReport: 'Blood report',
  prescription: 'Prescription',
  dischargeSummary: 'Discharge summary',
  imaging: 'Medical scan / X-ray',
  medicalRecord: 'Medical record',
}

export const MAX_MEDICINES = 15
