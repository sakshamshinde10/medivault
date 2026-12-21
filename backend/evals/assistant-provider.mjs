import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import { createAiProviders } from '../src/ai/providers/factory.js'
import { createMemoryVectorStore } from '../src/ai/retrieval/vectorStore.js'
import { loadConfig } from '../src/config/env.js'
import { createAssistantService } from '../src/modules/assistant/assistant.service.js'
import { User } from '../src/modules/auth/user.model.js'
import { MedicalDocument } from '../src/modules/documents/document.model.js'
import { Conflict } from '../src/modules/health/conflict.model.js'
import { PatientProfile } from '../src/modules/profile/profile.model.js'

try {
  process.loadEnvFile?.(new URL('../.env', import.meta.url))
} catch {
  // .env may not exist when environment variables are passed directly.
}

let mongoServer = null
let initialized = false

const SEED_DOCS = {
  cbc_old: {
    _id: 'doc_eval_cbc_old',
    title: 'January Blood Report',
    type: 'bloodReport',
    facility: 'Example Diagnostic Centre',
    date: '2026-01-10',
    status: 'confirmed',
    fileKey: 'eval/cbc_old.pdf',
    fileName: 'cbc_old.pdf',
    mimeType: 'application/pdf',
    size: 1024,
    sha256: 'eval-sha-cbc-old',
    sourceText: [
      'EXAMPLE DIAGNOSTIC CENTRE',
      'Complete Blood Count Date: 10-Jan-2026',
      'Haemoglobin ........ 11.4 g/dL (12.0 - 16.0)',
      'WBC count .......... 6.8 x10^3/uL',
      'Platelet count ..... 2.4 lakh/uL',
    ],
    fields: [
      { id: 'f1', key: 'hemoglobin', value: '11.4', original: '11.4', unit: 'g/dL', reference: '12.0 - 16.0', confidence: 0.95, line: 2, state: 'confirmed' },
      { id: 'f2', key: 'wbc', value: '6.8', original: '6.8', unit: 'x10^3/uL', reference: null, confidence: 0.92, line: 3, state: 'confirmed' },
      { id: 'f3', key: 'platelets', value: '2.4', original: '2.4', unit: 'lakh/uL', reference: null, confidence: 0.91, line: 4, state: 'confirmed' },
    ],
  },
  cbc: {
    _id: 'doc_eval_cbc',
    title: 'March Blood Report',
    type: 'bloodReport',
    facility: 'Example Diagnostic Centre',
    date: '2026-03-10',
    status: 'confirmed',
    fileKey: 'eval/cbc.pdf',
    fileName: 'cbc.pdf',
    mimeType: 'application/pdf',
    size: 1024,
    sha256: 'eval-sha-cbc',
    sourceText: [
      'EXAMPLE DIAGNOSTIC CENTRE',
      'Complete Blood Count Date: 10-Mar-2026',
      'Haemoglobin ........ 10.2 g/dL (12.0 - 16.0)',
      'WBC count .......... 7.2 x10^3/uL',
      'Platelet count ..... 2.5 lakh/uL',
    ],
    fields: [
      { id: 'f1', key: 'hemoglobin', value: '10.2', original: '10.2', unit: 'g/dL', reference: '12.0 - 16.0', confidence: 0.96, line: 2, state: 'confirmed' },
      { id: 'f2', key: 'wbc', value: '7.2', original: '7.2', unit: 'x10^3/uL', reference: null, confidence: 0.93, line: 3, state: 'confirmed' },
      { id: 'f3', key: 'platelets', value: '2.5', original: '2.5', unit: 'lakh/uL', reference: null, confidence: 0.92, line: 4, state: 'confirmed' },
    ],
  },
  rx: {
    _id: 'doc_eval_rx',
    title: 'Clinic Prescription',
    type: 'prescription',
    facility: 'Sunrise Clinic',
    date: '2026-02-01',
    status: 'conflict',
    conflictOpen: true,
    fileKey: 'eval/rx.pdf',
    fileName: 'rx.pdf',
    mimeType: 'application/pdf',
    size: 1024,
    sha256: 'eval-sha-rx',
    sourceText: ['Sunrise Clinic Date: 01-Feb-2026', 'Rx Tab Metformin 500 mg once daily'],
    fields: [
      { id: 'f1', key: 'medication', value: 'Metformin', original: 'Metformin', unit: null, reference: null, confidence: 0.94, line: 1, state: 'confirmed' },
      { id: 'f2', key: 'dose', value: '500 mg', original: '500 mg', unit: null, reference: null, confidence: 0.93, line: 1, state: 'confirmed' },
    ],
  },
  dis: {
    _id: 'doc_eval_dis',
    title: 'Hospital Discharge Summary',
    type: 'dischargeSummary',
    facility: 'District Hospital',
    date: '2026-03-14',
    status: 'conflict',
    conflictOpen: true,
    fileKey: 'eval/dis.pdf',
    fileName: 'dis.pdf',
    mimeType: 'application/pdf',
    size: 1024,
    sha256: 'eval-sha-dis',
    sourceText: ['District Hospital Discharge: 14-Mar-2026', 'Continue Metformin 250 mg daily'],
    fields: [
      { id: 'f1', key: 'medication', value: 'Metformin', original: 'Metformin', unit: null, reference: null, confidence: 0.92, line: 1, state: 'confirmed' },
      { id: 'f2', key: 'dose', value: '250 mg', original: '250 mg', unit: null, reference: null, confidence: 0.91, line: 1, state: 'confirmed' },
    ],
  },
}

async function ensureDb() {
  if (initialized) return
  mongoServer = await MongoMemoryServer.create()
  await mongoose.connect(mongoServer.getUri(), { dbName: 'medivault_eval' })
  initialized = true

  const shutdown = async () => {
    await mongoose.disconnect().catch(() => {})
    await mongoServer?.stop().catch(() => {})
  }
  process.once('exit', () => {
    void shutdown()
  })
}

export default class MedivaultAssistantProvider {
  id() {
    return 'medivault-assistant-local'
  }

  async callApi(prompt, context) {
    await ensureDb()
    const vars = context?.vars ?? {}
    const patientId = `usr_eval_${vars.id ?? Date.now()}`

    // Isolate each eval case in memory
    await Promise.all([
      User.deleteMany({ _id: patientId }),
      PatientProfile.deleteMany({ patientId }),
      MedicalDocument.deleteMany({ patientId }),
      Conflict.deleteMany({ patientId }),
    ])

    await User.create({
      _id: patientId,
      name: 'Synthetic Eval Patient',
      email: `${patientId}@example.test`,
      passwordHash: 'not-used-in-eval',
      role: 'patient',
      preferences: { preferredLanguage: vars.language ?? 'en', accessibility: [] },
    })

    await PatientProfile.create({
      patientId,
      fullName: 'Synthetic Eval Patient',
      dateOfBirth: '1985-05-15',
      gender: 'female',
      contactPhone: '9000000000',
      bloodGroup: 'B+',
      weightKg: 62,
      address: '1 Demo Street',
      city: 'Pune',
      state: 'Maharashtra',
      pinCode: '411001',
      allergies: ['Penicillin - rash'],
      conditions: [],
      medications: [],
      surgeries: [],
      hospitalisations: [],
      emergencyName: 'Demo Contact',
      emergencyRelationship: 'Sibling',
      emergencyPhone: '9000000001',
      preferredLanguage: vars.language ?? 'en',
      accessibility: [],
      completedAt: new Date(),
    })

    for (const seed of vars.docs ?? []) {
      const tpl = SEED_DOCS[seed]
      if (!tpl) continue
      await MedicalDocument.create({
        ...tpl,
        _id: `${tpl._id}_${vars.id}`,
        patientId,
        sha256: `${tpl.sha256}_${vars.id}`,
      })
    }

    if (vars.withConflict) {
      await Conflict.create({
        patientId,
        kind: 'medicationDose',
        subject: 'Metformin',
        status: 'open',
        sides: [
          { documentId: `doc_eval_rx_${vars.id}`, date: '2026-02-01', value: '500 mg' },
          { documentId: `doc_eval_dis_${vars.id}`, date: '2026-03-14', value: '250 mg' },
        ],
        signature: `eval-conflict-${vars.id}`,
      })
    }

    const config = loadConfig(process.env)
    const ai = createAiProviders(config)
    const assistant = createAssistantService({
      ai: ai.textProvider,
      vectors: createMemoryVectorStore(),
    })

    const result = await assistant.ask(patientId, prompt, {
      language: vars.language ?? 'en',
    })

    return {
      output: JSON.stringify(result),
      tokenUsage: { total: 0 },
    }
  }
}
