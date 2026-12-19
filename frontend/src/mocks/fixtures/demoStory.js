/*
 * The repeatable demo story. All data is synthetic.
 * Later steps build the full fixtures from these same facts so every screen agrees.
 */
export const demoStory = {
  hemoglobin: {
    unit: 'g/dL',
    reference: { low: 12, high: 16 },
    readings: [
      { date: '2026-01-12', value: 11.4 },
      { date: '2026-03-10', value: 10.2 },
    ],
  },
  medication: {
    name: 'Metformin',
    prescription: { date: '2026-01-20', dose: '500 mg' },
    discharge: { date: '2026-03-14', dose: '250 mg' },
  },
  gaps: ['2026-02', '2026-04', '2026-05'],
}
