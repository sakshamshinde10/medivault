import { describe, expect, it } from 'vitest'
import { parseLooseDate, plausibleDate } from '../src/ai/extraction/dates.js'
import { normaliseExtraction } from '../src/ai/extraction/normalise.js'
import { bloodRaw } from './documents.helpers.js'

const NOW = new Date('2026-06-01T10:00:00Z')

describe('dates', () => {
  it.each([
    ['14-Mar-2026', '2026-03-14'],
    ['05/03/2026', '2026-03-05'], // day first
    ['5.3.26', '2026-03-05'],
    ['March 14, 2026', '2026-03-14'],
    ['2026-03-14', '2026-03-14'],
    ['31/02/2026', null],
    ['yesterday', null],
  ])('%s -> %s', (input, expected) => expect(parseLooseDate(input)).toBe(expected))

  it('rejects dates in the future', () => {
    expect(plausibleDate('2026-06-01', NOW)).toBe(true)
    expect(plausibleDate('2027-01-01', NOW)).toBe(false)
  })
})

describe('normaliseExtraction', () => {
  it('rejects documents that are not medical or not readable', () => {
    expect(() => normaliseExtraction(bloodRaw({ isMedicalDocument: false }))).toThrow(/NOT_MEDICAL/)
    expect(() => normaliseExtraction(bloodRaw({ documentType: 'other' }))).toThrow(/NOT_MEDICAL/)
    expect(() => normaliseExtraction(bloodRaw({ sourceLines: ['one'] }))).toThrow(/UNREADABLE/)
  })

  it('drops keys that do not belong to the document type and fills the missing ones as null', () => {
    const raw = bloodRaw({
      fields: [
        {
          key: 'hemoglobin',
          value: '10.2',
          unit: 'g/dL',
          reference: null,
          confidence: 0.9,
          line: 2,
        },
        {
          key: 'diagnosis',
          value: 'invented',
          unit: null,
          reference: null,
          confidence: 0.9,
          line: 1,
        },
      ],
    })
    const { fields } = normaliseExtraction(raw, { uploadedAt: NOW })
    expect(fields.map((f) => f.key)).toEqual(['reportDate', 'hemoglobin', 'wbc', 'platelets'])
    expect(fields[0]).toMatchObject({ value: null, confidence: 0, state: 'extracted' })
    expect(fields.map((f) => f.id)).toEqual(['f1', 'f2', 'f3', 'f4'])
  })

  it('distrusts a value that is not in the source text', () => {
    const raw = bloodRaw()
    raw.fields[1].value = '13.9' // the page says 10.2
    const result = normaliseExtraction(raw, { uploadedAt: NOW })
    expect(result.fields[1]).toMatchObject({ value: '13.9', line: -1 })
    expect(result.fields[1].confidence).toBeLessThanOrEqual(0.5)
    expect(result.warnings).toContain('NOT_IN_SOURCE:hemoglobin')
  })

  it('corrects a wrong line number when the value is elsewhere in the text', () => {
    const raw = bloodRaw()
    raw.fields[1].line = 4
    expect(normaliseExtraction(raw, { uploadedAt: NOW }).fields[1].line).toBe(2)
  })

  it('clamps confidence and strips a unit glued to a number', () => {
    const raw = bloodRaw()
    raw.fields[1] = {
      key: 'hemoglobin',
      value: '10.2 g/dL',
      unit: null,
      reference: null,
      confidence: 7,
      line: 2,
    }
    const f = normaliseExtraction(raw, { uploadedAt: NOW }).fields[1]
    expect(f).toMatchObject({ value: '10.2', unit: 'g/dL', confidence: 1 })
  })

  it('falls back to the upload day when the date is missing or in the future', () => {
    const raw = bloodRaw({ documentDate: '2031-01-01' })
    raw.fields[0].value = null
    const result = normaliseExtraction(raw, { uploadedAt: NOW })
    expect(result.date).toBe('2026-06-01')
    expect(result.warnings).toContain('DATE_FROM_UPLOAD')
  })

  it('keeps medicines grouped and in order on a prescription', () => {
    const rx = {
      isMedicalDocument: true,
      documentType: 'prescription',
      title: null,
      facility: null,
      documentDate: '2026-01-20',
      language: 'English',
      sourceLines: ['Dr. A. Joshi', 'Metformin 500 mg 1 tab BD', 'Iron tab 100 mg OD'],
      fields: [
        {
          key: 'prescriber',
          value: 'Dr. A. Joshi',
          unit: null,
          reference: null,
          confidence: 0.9,
          line: 0,
        },
        {
          key: 'medication',
          value: 'Metformin',
          unit: null,
          reference: null,
          confidence: 0.9,
          line: 1,
        },
        { key: 'dose', value: '500 mg', unit: null, reference: null, confidence: 0.9, line: 1 },
        { key: 'frequency', value: 'BD', unit: null, reference: null, confidence: 0.8, line: 1 },
        {
          key: 'medication',
          value: 'Iron tab',
          unit: null,
          reference: null,
          confidence: 0.9,
          line: 2,
        },
        { key: 'dose', value: '100 mg', unit: null, reference: null, confidence: 0.9, line: 2 },
      ],
      warnings: [],
    }
    const { fields, title } = normaliseExtraction(rx, { uploadedAt: NOW })
    expect(title).toBe('Prescription')
    expect(fields.map((f) => `${f.key}:${f.value}`)).toEqual([
      'prescriber:Dr. A. Joshi',
      'prescriptionDate:null',
      'medication:Metformin',
      'dose:500 mg',
      'frequency:BD',
      'medication:Iron tab',
      'dose:100 mg',
      'frequency:null',
    ])
  })
})
