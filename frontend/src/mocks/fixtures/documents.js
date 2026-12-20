import { demoStory } from './demoStory'

/*
 * Synthetic documents for the demo patient. Each document keeps its original text (what the
 * scan said) separate from the extracted fields (what the AI read), so the review screen can
 * always show the original beside the interpretation.
 *
 * Field state: extracted -> confirmed | edited | rejected. `original` never changes.
 */
const field = (id, key, value, options = {}) => ({
  id,
  key,
  value,
  original: value,
  unit: options.unit ?? null,
  reference: options.reference ?? null,
  confidence: options.confidence ?? 0.95,
  state: options.state ?? 'extracted',
  line: options.line ?? -1,
})

const facilityFor = {
  bloodReport: 'Example Diagnostic Centre',
  prescription: 'Example Community Clinic',
  dischargeSummary: 'Example District Hospital',
}

export const seedDocuments = () => [
  {
    id: 'doc_discharge_mar',
    fileName: 'discharge-summary-mar-2026.pdf',
    size: 241664,
    mimeType: 'application/pdf',
    title: 'Discharge Summary',
    type: 'dischargeSummary',
    facility: facilityFor.dischargeSummary,
    date: demoStory.medication.discharge.date,
    status: 'conflict',
    baseStatus: 'conflict',
    sourceText: [
      'EXAMPLE DISTRICT HOSPITAL',
      'DISCHARGE SUMMARY',
      'Patient: Asha Patil        Discharged: 14-Mar-2026',
      'Diagnosis: Type 2 diabetes mellitus; anaemia',
      'Medication on discharge:',
      `  ${demoStory.medication.name} ${demoStory.medication.discharge.dose}`,
      'Advice: review after 2 wks, low-sugar diet',
    ],
    fields: [
      field('f1', 'dischargeDate', '14-Mar-2026', { line: 2, confidence: 0.97 }),
      field('f2', 'diagnosis', 'Type 2 diabetes mellitus; anaemia', { line: 3, confidence: 0.93 }),
      field('f3', 'medication', demoStory.medication.name, { line: 5, confidence: 0.96 }),
      field('f4', 'dose', demoStory.medication.discharge.dose, { line: 5, confidence: 0.9 }),
      field('f5', 'followUp', 'review after 2 wks', { line: 6, confidence: 0.66 }),
    ],
  },
  {
    id: 'doc_cbc_mar',
    fileName: 'blood-report-mar-2026.pdf',
    size: 184320,
    mimeType: 'application/pdf',
    title: 'Complete Blood Count',
    type: 'bloodReport',
    facility: facilityFor.bloodReport,
    date: demoStory.hemoglobin.readings[1].date,
    status: 'needsReview',
    sourceText: [
      'EXAMPLE DIAGNOSTIC CENTRE',
      'Complete Blood Count',
      'Patient: Asha Patil',
      'Haemoglobin ........ 10.2 g/dL    (12.0 - 16.0)',
      'WBC count .......... 7.4 x10^3/uL',
      'Platelet count ..... 2.1 lakh/uL   (smudged)',
      'Remarks: anaemia persists',
    ],
    fields: [
      field('f1', 'reportDate', null, { line: -1, confidence: 0 }),
      field('f2', 'hemoglobin', '10.2', {
        unit: 'g/dL',
        reference: '12.0 – 16.0',
        line: 3,
        confidence: 0.94,
      }),
      field('f3', 'wbc', '7.4', { unit: '×10³/µL', line: 4, confidence: 0.9 }),
      field('f4', 'platelets', '2.1', { unit: 'lakh/µL', line: 5, confidence: 0.58 }),
    ],
  },
  {
    id: 'doc_rx_jan',
    fileName: 'prescription-jan-2026.pdf',
    size: 96256,
    mimeType: 'application/pdf',
    title: 'Prescription',
    type: 'prescription',
    facility: facilityFor.prescription,
    date: demoStory.medication.prescription.date,
    status: 'confirmed',
    sourceText: [
      'EXAMPLE COMMUNITY CLINIC',
      'Dr. A. Joshi, MBBS',
      'Date: 20-Jan-2026     Patient: Asha Patil',
      'Rx',
      `  ${demoStory.medication.name} ${demoStory.medication.prescription.dose}`,
      '  1 tab twice daily after meals',
    ],
    fields: [
      field('f1', 'prescriber', 'Dr. A. Joshi', { line: 1, state: 'confirmed' }),
      field('f2', 'medication', demoStory.medication.name, { line: 4, state: 'confirmed' }),
      field('f3', 'dose', demoStory.medication.prescription.dose, { line: 4, state: 'confirmed' }),
      field('f4', 'frequency', 'twice daily after meals', { line: 5, state: 'confirmed' }),
    ],
  },
  {
    id: 'doc_cbc_jan',
    fileName: 'blood-report-jan-2026.pdf',
    size: 178176,
    mimeType: 'application/pdf',
    title: 'Complete Blood Count',
    type: 'bloodReport',
    facility: facilityFor.bloodReport,
    date: demoStory.hemoglobin.readings[0].date,
    status: 'confirmed',
    sourceText: [
      'EXAMPLE DIAGNOSTIC CENTRE',
      'Complete Blood Count',
      'Patient: Asha Patil        Date: 12-Jan-2026',
      'Haemoglobin ........ 11.4 g/dL    (12.0 - 16.0)',
      'WBC count .......... 6.9 x10^3/uL',
      'Platelet count ..... 2.5 lakh/uL',
      'Remarks: mild anaemia, iron-rich diet advised',
    ],
    fields: [
      field('f1', 'reportDate', '12-Jan-2026', { line: 2, state: 'confirmed' }),
      field('f2', 'hemoglobin', '11.4', {
        unit: 'g/dL',
        reference: '12.0 – 16.0',
        line: 3,
        state: 'confirmed',
      }),
      field('f3', 'wbc', '6.9', { unit: '×10³/µL', line: 4, state: 'confirmed' }),
      field('f4', 'platelets', '2.5', { unit: 'lakh/µL', line: 5, state: 'confirmed' }),
    ],
  },
]

/** How long a freshly uploaded document stays in "processing" in the mock. */
export const PROCESSING_MS = 3200

const typeFromName = (name = '') => {
  if (/rx|prescri/i.test(name)) return 'prescription'
  if (/disch/i.test(name)) return 'dischargeSummary'
  return 'bloodReport'
}

const titles = {
  bloodReport: 'Complete Blood Count',
  prescription: 'Prescription',
  dischargeSummary: 'Discharge Summary',
}

/** A document that has just been accepted; fields appear once processing "finishes". */
export function createUploadedDocument({
  id,
  name,
  size = null,
  mimeType = null,
  now = Date.now(),
}) {
  const type = typeFromName(name)
  return {
    id,
    title: titles[type],
    type,
    facility: facilityFor[type],
    date: new Date(now).toISOString().slice(0, 10),
    status: 'processing',
    readyAt: now + PROCESSING_MS,
    fileName: name,
    size,
    mimeType,
    sourceText: null,
    fields: [],
  }
}

const generated = {
  bloodReport: () => ({
    sourceText: [
      'EXAMPLE DIAGNOSTIC CENTRE',
      'Complete Blood Count',
      'Patient: (name not legible)',
      'Haemoglobin ........ 10.9 g/dL    (12.0 - 16.0)',
      'WBC count .......... 6.8 x10^3/uL',
      'Platelet count ..... 2.4 lakh/uL   (faint)',
    ],
    fields: [
      field('f1', 'reportDate', null, { confidence: 0 }),
      field('f2', 'hemoglobin', '10.9', {
        unit: 'g/dL',
        reference: '12.0 – 16.0',
        line: 3,
        confidence: 0.92,
      }),
      field('f3', 'wbc', '6.8', { unit: '×10³/µL', line: 4, confidence: 0.88 }),
      field('f4', 'platelets', '2.4', { unit: 'lakh/µL', line: 5, confidence: 0.61 }),
    ],
  }),
  prescription: () => ({
    sourceText: [
      'EXAMPLE COMMUNITY CLINIC',
      '(doctor name not legible)',
      'Rx',
      `  ${demoStory.medication.name} ${demoStory.medication.prescription.dose}`,
      '  1 tab BD after food',
    ],
    fields: [
      field('f1', 'prescriber', null, { confidence: 0 }),
      field('f2', 'medication', demoStory.medication.name, { line: 3, confidence: 0.95 }),
      field('f3', 'dose', demoStory.medication.prescription.dose, { line: 3, confidence: 0.9 }),
      field('f4', 'frequency', 'BD after food', { line: 4, confidence: 0.71 }),
    ],
  }),
  dischargeSummary: () => ({
    sourceText: [
      'EXAMPLE DISTRICT HOSPITAL',
      'DISCHARGE SUMMARY',
      'Dx: Type 2 diabetes mellitus',
      `Medication: ${demoStory.medication.name} ${demoStory.medication.discharge.dose}`,
      'F/u: 2 wks',
    ],
    fields: [
      field('f1', 'diagnosis', 'Type 2 diabetes mellitus', { line: 2, confidence: 0.91 }),
      field('f2', 'medication', demoStory.medication.name, { line: 3, confidence: 0.94 }),
      field('f3', 'dose', demoStory.medication.discharge.dose, { line: 3, confidence: 0.89 }),
      field('f4', 'followUp', '2 wks', { line: 4, confidence: 0.63 }),
    ],
  }),
}

/** Moves a processing document to "needs review" once its time is up. */
export function settleDocument(doc, now = Date.now()) {
  if (doc.status !== 'processing' || now < doc.readyAt) return doc
  Object.assign(doc, generated[doc.type](), { status: 'needsReview' })
  delete doc.readyAt
  return doc
}

/** Derives the document status from its fields. Conflicts stay until the timeline resolves them. */
export function recomputeStatus(doc) {
  if (doc.status === 'processing') return doc
  if (doc.baseStatus === 'conflict') {
    doc.status = 'conflict'
    return doc
  }
  doc.status = doc.fields.some((f) => f.state === 'extracted' && f.value !== null)
    ? 'needsReview'
    : 'confirmed'
  return doc
}
