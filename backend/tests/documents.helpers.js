import { ProcessingError } from '../src/lib/processingError.js'

export const pdfBytes = (seed = 'a') =>
  Buffer.from(`%PDF-1.4\n% synthetic test file ${seed}\n%%EOF\n`, 'latin1')
export const pngBytes = (seed = 'a') =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(seed)])

export const bloodRaw = (over = {}) => ({
  isMedicalDocument: true,
  documentType: 'bloodReport',
  title: 'Complete Blood Count',
  facility: 'Example Diagnostic Centre',
  documentDate: '2026-03-14',
  language: 'English',
  sourceLines: [
    'EXAMPLE DIAGNOSTIC CENTRE',
    'Complete Blood Count   Date: 14-Mar-2026',
    'Haemoglobin ........ 10.2 g/dL (12.0 - 16.0)',
    'WBC count .......... 7.4 x10^3/uL',
    'Platelet count ..... 2.1 lakh/uL (smudged)',
  ],
  fields: [
    {
      key: 'reportDate',
      value: '14-Mar-2026',
      unit: null,
      reference: null,
      confidence: 0.97,
      line: 1,
    },
    {
      key: 'hemoglobin',
      value: '10.2',
      unit: 'g/dL',
      reference: '12.0 - 16.0',
      confidence: 0.94,
      line: 2,
    },
    { key: 'wbc', value: '7.4', unit: 'x10^3/uL', reference: null, confidence: 0.9, line: 3 },
    { key: 'platelets', value: '2.1', unit: 'lakh/uL', reference: null, confidence: 0.58, line: 4 },
  ],
  warnings: [],
  ...over,
})

/** Bag-of-words vector: texts sharing words are close. Deterministic, no network. */
export const wordVector = (text) => {
  const v = new Array(64).fill(0)
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) ?? []) {
    let h = 0
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) % 64
    v[h] += 1
  }
  return v
}

/** A stand-in for Gemini: returns what it is told to, or throws. */
export const fakeExtractor = (
  behaviour = bloodRaw(),
  writer = async () => GOOD_EXPLANATION,
  answerer = async () => ({
    found: false,
    answerType: 'not_found',
    answer: 'I could not find this in the available records.',
    citedSourceIds: [],
    uncertaintyNote: null,
    followUps: [],
  }),
  understander = async () => ({
    kind: 'patient_records',
    language: 'en',
    domains: ['labs', 'medications', 'conditions', 'allergies', 'bloodGroup', 'hospitalVisits', 'documents'],
    labKeys: [],
    medicationTerms: [],
    compareHistory: false,
    needsVectorSearch: true,
    searchQuery: '',
    clarificationQuestion: null,
    urgentWarning: false,
  }),
) => {
  const calls = []
  const prompts = []
  const answers = []
  const understands = []
  const embedded = []
  return {
    name: 'fake',
    calls,
    prompts,
    answers,
    understands,
    embedded,
    async embed(texts) {
      embedded.push(...texts)
      return texts.map(wordVector)
    },
    async understand(input) {
      understands.push(input.prompt)
      return understander(input.prompt)
    },
    async answer(input) {
      answers.push(input.prompt)
      return answerer(input.prompt)
    },
    async write({ prompt }) {
      prompts.push(prompt)
      return writer(prompt)
    },
    async extract(input) {
      calls.push(input.mimeType)
      const result = typeof behaviour === 'function' ? behaviour(input) : behaviour
      if (result instanceof Error) throw result
      return result
    },
  }
}

export const failing = (code) => new ProcessingError(code)

const f = (key, value, line, over = {}) => ({
  key,
  value,
  unit: null,
  reference: null,
  confidence: 0.95,
  line,
  ...over,
})

export const rxRaw = (dose = '500 mg', date = '2026-01-20') => ({
  isMedicalDocument: true,
  documentType: 'prescription',
  title: 'Prescription',
  facility: 'Example Community Clinic',
  documentDate: date,
  language: 'English',
  sourceLines: [
    'EXAMPLE COMMUNITY CLINIC',
    'Dr. A. Joshi',
    `Metformin ${dose}`,
    '1 tab twice daily',
  ],
  fields: [
    f('prescriber', 'Dr. A. Joshi', 1),
    f('medication', 'Metformin', 2),
    f('dose', dose, 2),
    f('frequency', 'twice daily', 3),
  ],
  warnings: [],
})

export const dischargeRaw = (dose = '250 mg', date = '2026-03-14') => ({
  isMedicalDocument: true,
  documentType: 'dischargeSummary',
  title: 'Discharge Summary',
  facility: 'Example District Hospital',
  documentDate: date,
  language: 'English',
  sourceLines: [
    'EXAMPLE DISTRICT HOSPITAL',
    'Diagnosis: Type 2 diabetes mellitus; anaemia',
    `Metformin ${dose}`,
  ],
  fields: [
    f('diagnosis', 'Type 2 diabetes mellitus; anaemia', 1),
    f('medication', 'Metformin', 2),
    f('dose', dose, 2),
  ],
  warnings: [],
})

/** Chooses what the fake model returns from a marker inside the uploaded file. */
export const bySeed =
  (table) =>
  ({ buffer }) => {
    const text = buffer.toString('latin1')
    const key = Object.keys(table).find((k) => text.includes(`file ${k}\n`))
    return table[key]
  }

export const GOOD_EXPLANATION =
  'Hemoglobin is a protein in your red blood cells that carries oxygen around your body. Your result is 10.2 g/dL, which is below the usual range of 12 to 16, and lower than your earlier reading of 11.4. A low hemoglobin can often be linked with anaemia, which means the blood carries less oxygen than it should. Please show this report to your doctor, who can tell you what it means for you.'
