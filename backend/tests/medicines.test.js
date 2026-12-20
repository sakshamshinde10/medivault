import { describe, expect, it } from 'vitest'
import { reviewMedicine, searchMedicines } from '../src/modules/medicines/review.js'

const patient = (over = {}) => ({
  age: 45,
  gender: 'male',
  allergies: [],
  conditions: [],
  medications: [],
  ...over,
})

describe('medicine search', () => {
  it('finds by brand, generic and strength, and ignores one-letter queries', () => {
    expect(searchMedicines('dolo')[0].generic).toBe('Paracetamol')
    expect(searchMedicines('metfor')[0].generic).toBe('Metformin')
    expect(searchMedicines('650 mg')[0].generic).toBe('Paracetamol')
    expect(searchMedicines('m')).toEqual([])
  })
})

describe('medicine review', () => {
  it('flags a recorded penicillin allergy', () => {
    const r = reviewMedicine({
      medicine: 'Amoxicillin',
      diagnosis: 'throat infection',
      patient: patient({ allergies: ['Penicillin - rash'] }),
    })
    expect(r.status).toBe('concern')
    expect(r.allergy).toHaveLength(1)
    expect(r.alternatives.map((a) => a.generic)).not.toContain('Amoxicillin + Clavulanic acid')
  })

  it('finds known interactions and duplicates', () => {
    const r = reviewMedicine({
      medicine: 'Ibuprofen',
      diagnosis: 'pain',
      patient: patient({ medications: ['Warfarin', 'Ibuprofen'], allergies: ['none known'] }),
    })
    expect(r.interactions.some((i) => i.severity === 'major')).toBe(true)
    expect(r.duplicates.length).toBeGreaterThan(0)
    expect(r.status).toBe('concern')
  })

  it('applies condition-based contraindications', () => {
    const r = reviewMedicine({
      medicine: 'Metformin',
      diagnosis: 'type 2 diabetes',
      patient: patient({ conditions: ['Chronic kidney disease'], allergies: ['x'] }),
    })
    expect(r.contraindications.length).toBe(1)
  })

  it('never claims safety when data is missing, and says when a medicine is unknown', () => {
    const missing = reviewMedicine({
      medicine: 'Paracetamol',
      diagnosis: 'fever',
      patient: patient(),
    })
    expect(missing.status).toBe('missing')
    expect(missing.missing.length).toBeGreaterThan(0)
    const unknown = reviewMedicine({
      medicine: 'Zzzcillin',
      diagnosis: 'fever',
      patient: patient(),
    })
    expect(unknown.verified).toBe(false)
    expect(unknown.status).toBe('review')
    const clear = reviewMedicine({
      medicine: 'Paracetamol',
      diagnosis: 'fever',
      patient: patient({ allergies: ['pollen'], conditions: ['migraine'] }),
    })
    expect(clear.status).toBe('noIssue')
  })
})

import { createExternalLookup } from '../src/modules/medicines/external.js'
import { enrichReview } from '../src/modules/medicines/review.js'

describe('external references', () => {
  const fakeFetch = (routes) => async (url) => {
    const hit = Object.entries(routes).find(([k]) => url.includes(k))
    if (!hit) return { ok: false, status: 404 }
    return { ok: true, json: async () => hit[1] }
  }
  const base = reviewMedicine({
    medicine: 'Ibuprofen',
    diagnosis: 'pain',
    patient: patient({ allergies: ['x'], conditions: ['y'] }),
  })

  it('adds cited evidence, matching label text to the other medicines only by name', async () => {
    const external = createExternalLookup({
      enabled: true,
      fetchImpl: fakeFetch({
        approximateTerm: {
          approximateGroup: { candidate: [{ rxcui: '5640', score: '10.5', name: 'Ibuprofen' }] },
        },
        'api.fda.gov': {
          results: [
            {
              indications_and_usage: ['Relief of pain'],
              drug_interactions: ['Warfarin: bleeding'],
            },
          ],
        },
      }),
    })
    const r = await enrichReview(base, { external, others: ['Warfarin'] })
    expect(r.evidence.map((e) => e.kind)).toEqual([
      'ingredient',
      'labelInteraction',
      'labelIndications',
    ])
    expect(r.evidence.every((e) => e.source)).toBe(true)
  })

  it('is silent when disabled or when the service fails, and never throws', async () => {
    expect((await enrichReview(base, { external: createExternalLookup() })).evidence).toEqual([])
    const down = createExternalLookup({
      enabled: true,
      fetchImpl: async () => {
        throw new Error('network')
      },
    })
    expect((await enrichReview(base, { external: down, others: [] })).evidence).toEqual([])
  })
})

describe('review categories', () => {
  it('always asks for doctor verification and flags mismatch and insufficient data', () => {
    const r = reviewMedicine({
      medicine: 'Paracetamol',
      diagnosis: 'type 2 diabetes',
      patient: patient(),
    })
    expect(r.categories).toEqual(expect.arrayContaining(['mismatch', 'insufficient', 'verify']))
  })
})
