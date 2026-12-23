import { describe, expect, it } from 'vitest'
import { overviewProblem, reportOverview, topicsOf } from '../src/ai/explain/overview.js'

const doc = { type: 'dischargeSummary', date: '2026-03-14' }
const fields = [
  { key: 'diagnosis', value: 'Type 2 diabetes' },
  { key: 'hemoglobin', value: '10.2', unit: 'g/dL', position: 'below' },
  { key: 'wbc', value: '7', position: 'within' },
]
const good = {
  summary: 'This discharge summary records type two diabetes and a low hemoglobin of 10.2.',
  topics: [
    {
      id: 't1',
      meaning: 'It means sugar stays high in the blood.',
      steps: ['Eat more vegetables and whole grains.', 'Walk every day.', 'See your doctor.'],
      urgent: 'See a doctor quickly if you feel faint or very thirsty.',
    },
  ],
}
const check = (change) =>
  overviewProblem(change(structuredClone(good)), {
    facts: 'hemoglobin: 10.2',
    ids: ['t1', 't2'],
    language: 'en',
  })

describe('report overview', () => {
  it('covers written diagnoses and out-of-range results only', () => {
    expect(topicsOf(fields).map((t) => [t.kind, t.name])).toEqual([
      ['diagnosis', 'Type 2 diabetes'],
      ['result', 'hemoglobin'],
    ])
  })

  it('accepts safe general guidance', () => {
    expect(check((o) => o)).toBeNull()
  })

  it.each([
    ['names a medicine', (o) => ((o.topics[0].steps[0] = 'Take Metformin daily.'), o)],
    ['gives a dose', (o) => ((o.topics[0].steps[0] = 'Take 500 mg of iron.'), o)],
    ['changes treatment', (o) => ((o.topics[0].steps[0] = 'Stop your medicine now.'), o)],
    ['diagnoses', (o) => ((o.topics[0].meaning = 'You have a serious disease.'), o)],
    ['invents a number', (o) => ((o.summary = 'Your sugar was 300 that day.'), o)],
  ])('refuses text that %s', (_n, change) => {
    expect(check(change)).not.toBeNull()
  })

  it('shows nothing when the model keeps breaking the rules or fails', async () => {
    const bad = { ...good, topics: [{ ...good.topics[0], urgent: 'Take 5 mg now please.' }] }
    let calls = 0
    const result = await reportOverview({
      writer: { answer: async () => (calls++, bad) },
      doc,
      fields,
    })
    expect(calls).toBe(2)
    expect(result).toEqual({ available: false, summary: null, topics: [] })
  })
})
