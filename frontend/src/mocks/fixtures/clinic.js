/*
 * Seed records for the demo doctor, written on the earlier (now expired and revoked) shares so the
 * workspace has history to show. Nothing here is counted in code: dashboards derive their numbers
 * from these records exactly as they would from the database.
 */
const DAY = 86_400_000
const at = (days) => new Date(Date.now() + days * DAY).toISOString()
const onDay = (days) => at(days).slice(0, 10)

const DOCTOR = { doctorId: 'usr_doctor_demo', doctorName: 'Dr. Rohan Kulkarni' }
const PATIENT = { patientId: 'usr_patient_demo', patientName: 'Asha Patil' }
const SHARE = { shareId: 'shr_seed_expired' }

export const seedClinic = () => ({
  consultations: [
    {
      id: 'cns_seed_1',
      ...DOCTOR,
      ...PATIENT,
      ...SHARE,
      status: 'finalised',
      visitDate: onDay(-2),
      complaint: 'Tiredness for three weeks.',
      observations: 'Pale conjunctiva noted. Blood report from the share reviewed.',
      assessment: 'Mild anaemia pattern on the reviewed report.',
      plan: 'Repeat blood count. Review diet. Follow up in two weeks.',
      referencedDocumentIds: ['doc_cbc_jan'],
      finalisedAt: at(-2),
      amendments: [],
      createdAt: at(-2),
      updatedAt: at(-2),
    },
  ],
  prescriptions: [
    {
      id: 'rx_seed_draft',
      number: 'RX-DRAFT-0001',
      ...DOCTOR,
      ...PATIENT,
      ...SHARE,
      registrationNumber: 'MH-DEMO-0001',
      patientAge: 41,
      patientGender: 'female',
      consultationId: 'cns_seed_1',
      status: 'draft',
      diagnosis: '',
      medicines: [
        {
          id: 'i_seed1',
          name: 'Ferrous sulphate',
          strength: '200 mg',
          form: 'tablet',
          dose: '1 tablet',
          frequency: 'once daily',
          duration: '30 days',
          instructions: 'After food',
        },
      ],
      advice: '',
      finalisedAt: null,
      signedAt: null,
      signedBy: null,
      cancelledAt: null,
      cancelReason: null,
      supersedesId: null,
      supersededById: null,
      createdAt: at(-2),
      updatedAt: at(-2),
    },
  ],
  labOrders: [],
  followUps: [
    {
      id: 'fu_seed_upcoming',
      ...DOCTOR,
      ...PATIENT,
      ...SHARE,
      consultationId: 'cns_seed_1',
      dueDate: onDay(12),
      reason: 'Review repeat blood count',
      status: 'scheduled',
      completedAt: null,
      createdAt: at(-2),
    },
    {
      id: 'fu_seed_overdue',
      ...DOCTOR,
      ...PATIENT,
      ...SHARE,
      consultationId: null,
      dueDate: onDay(-1),
      reason: 'Medication review',
      status: 'scheduled',
      completedAt: null,
      createdAt: at(-9),
    },
  ],
  clinicalDocs: [],
  audit: [
    ['recordOpened', -2, null, null],
    ['documentAccessed', -2, 'Complete Blood Count', 'doc_cbc_jan'],
    ['consultationCreated', -2, null, 'cns_seed_1'],
    ['consultationFinalised', -2, null, 'cns_seed_1'],
    ['prescriptionDrafted', -2, 'RX-DRAFT-0001', 'rx_seed_draft'],
    ['followUpCreated', -2, 'Review repeat blood count', 'fu_seed_upcoming'],
  ].map(([type, days, label, refId], i) => ({
    id: `aud_seed_${i}`,
    doctorId: DOCTOR.doctorId,
    type,
    ...PATIENT,
    ...SHARE,
    refId,
    label,
    at: new Date(Date.now() + days * DAY + i * 60_000).toISOString(),
  })),
})
