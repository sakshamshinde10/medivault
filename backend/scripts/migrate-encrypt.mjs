import dns from 'node:dns'
import mongoose from 'mongoose'
import { loadConfig } from '../src/config/env.js'
import { connectDb } from '../src/db/connect.js'
import {
  decryptBuffer,
  decryptString,
  encryptBuffer,
  encryptString,
  isEncryptedBuffer,
  isEncryptedString,
} from '../src/lib/crypto/envelope.js'
import { createKeyManager, setKeyManager } from '../src/lib/crypto/kms.js'
import { createLocalStorage } from '../src/lib/storage.js'
import { createSupabaseStorage } from '../src/lib/supabaseStorage.js'

/**
 * Idempotent plaintext -> AES-256-GCM migration script.
 * Usage:
 *   node --env-file=.env scripts/migrate-encrypt.mjs [--dry-run]
 *
 * - Covers MongoDB collections, Supabase/local binary files, and Supabase pgvector document_chunks.
 * - Never prints medical content, keys, or tokens.
 * - Safe to re-run: skips records, files, and chunks already encrypted with `__enc1:` / `MPENC1\n`.
 * - Verifies round-trip decryption before counting any item as migrated.
 */

const DRY_RUN = process.argv.includes('--dry-run')
const config = loadConfig(process.env)
setKeyManager(createKeyManager({ env: config.env, ...config.encryption }))

if (!config.mongoUri) {
  console.error('MONGODB_URI is required.')
  process.exit(1)
}

if (config.mongoUri.startsWith('mongodb+srv://')) {
  dns.setServers(['8.8.8.8', '8.8.4.4'])
}

const TARGETS = [
  {
    collection: 'medicaldocuments',
    fields: [
      'facility',
      'sourceText[]',
      'fields[].value',
      'fields[].original',
      'fields[].unit',
      'fields[].reference',
    ],
  },
  {
    collection: 'consultations',
    fields: [
      'complaint',
      'symptoms',
      'symptomDuration',
      'medicalHistory',
      'knownAllergies',
      'currentMedications',
      'observations',
      'examinationNotes',
      'diagnosis',
      'assessment',
      'plan',
      'additionalNotes',
      'amendments[].text',
      'amendments[].reason',
    ],
  },
  {
    collection: 'prescriptions',
    fields: [
      'diagnosis',
      'advice',
      'medicines[].name',
      'medicines[].genericName',
      'medicines[].brandName',
      'medicines[].strength',
      'medicines[].form',
      'medicines[].dose',
      'medicines[].route',
      'medicines[].frequency',
      'medicines[].duration',
      'medicines[].quantity',
      'medicines[].instructions',
      'laboratoryTests[].testName',
      'laboratoryTests[].category',
      'laboratoryTests[].reason',
      'laboratoryTests[].clinicalIndication',
      'laboratoryTests[].instructions',
    ],
  },
  {
    collection: 'patientprofiles',
    fields: ['conditions[]', 'allergies[]', 'medications[]', 'surgeries[]', 'hospitalisations[]'],
  },
]

function encryptSpec(doc, spec) {
  let changed = false
  if (spec.includes('[]')) {
    const [arrKey, subKey] = spec.split('[]')
    const arr = doc[arrKey]
    if (!Array.isArray(arr)) return false
    if (!subKey) {
      doc[arrKey] = arr.map((v) => {
        if (typeof v === 'string' && v.length > 0 && !isEncryptedString(v)) {
          changed = true
          const enc = encryptString(v)
          if (decryptString(enc) !== v) throw new Error('Round-trip verification failed')
          return enc
        }
        return v
      })
    } else {
      const field = subKey.replace(/^\./, '')
      for (const item of arr) {
        const v = item?.[field]
        if (typeof v === 'string' && v.length > 0 && !isEncryptedString(v)) {
          changed = true
          const enc = encryptString(v)
          if (decryptString(enc) !== v) throw new Error('Round-trip verification failed')
          item[field] = enc
        }
      }
    }
    return changed
  }
  const v = doc[spec]
  if (typeof v === 'string' && v.length > 0 && !isEncryptedString(v)) {
    const enc = encryptString(v)
    if (decryptString(enc) !== v) throw new Error('Round-trip verification failed')
    doc[spec] = enc
    return true
  }
  return false
}

const report = {
  dryRun: DRY_RUN,
  collections: {},
  files: { inspected: 0, encrypted: 0, alreadyEncrypted: 0, skippedDeleted: 0, failed: 0 },
  pgvectorChunks: { inspected: 0, encrypted: 0, alreadyEncrypted: 0, failed: 0 },
}

async function migratePgvectorChunks() {
  if (!config.supabase.url || !config.supabase.serviceKey) return
  const base = `${config.supabase.url.replace(/\/$/, '')}/rest/v1`
  const headers = {
    apikey: config.supabase.serviceKey,
    Authorization: `Bearer ${config.supabase.serviceKey}`,
    'Content-Type': 'application/json',
  }
  const res = await fetch(`${base}/document_chunks?select=id,content`, { headers })
  if (!res.ok) {
    throw new Error(`Supabase document_chunks read failed: ${res.status}`)
  }
  const rows = await res.json()
  for (const row of rows) {
    report.pgvectorChunks.inspected++
    if (isEncryptedString(row.content)) {
      report.pgvectorChunks.alreadyEncrypted++
      continue
    }
    try {
      const enc = encryptString(row.content)
      if (decryptString(enc) !== row.content) {
        throw new Error('Chunk round-trip verification failed')
      }
      if (!DRY_RUN) {
        const patch = await fetch(
          `${base}/document_chunks?id=eq.${encodeURIComponent(row.id)}`,
          {
            method: 'PATCH',
            headers: { ...headers, Prefer: 'return=minimal' },
            body: JSON.stringify({ content: enc }),
          },
        )
        if (!patch.ok) throw new Error(`PATCH ${patch.status}`)
      }
      report.pgvectorChunks.encrypted++
    } catch {
      report.pgvectorChunks.failed++
    }
  }
}

async function run() {
  await connectDb(config.mongoUri, { info: () => {}, warn: () => {}, error: console.error })
  const db = mongoose.connection.db

  for (const target of TARGETS) {
    const col = db.collection(target.collection)
    const stats = { inspected: 0, encrypted: 0, alreadyEncrypted: 0, failed: 0 }
    for await (const raw of col.find({})) {
      stats.inspected++
      try {
        const copy = structuredClone(raw)
        let changed = false
        for (const spec of target.fields) {
          if (encryptSpec(copy, spec)) changed = true
        }
        if (!changed) {
          stats.alreadyEncrypted++
          continue
        }
        if (!DRY_RUN) {
          const { _id, ...updates } = copy
          await col.replaceOne({ _id }, { _id, ...updates })
        }
        stats.encrypted++
      } catch {
        stats.failed++
      }
    }
    report.collections[target.collection] = stats
  }

  // Encrypt stored binary files
  const storage =
    config.supabase.url && config.supabase.serviceKey
      ? createSupabaseStorage({
          url: config.supabase.url,
          serviceKey: config.supabase.serviceKey,
          bucket: config.supabase.bucket,
        })
      : createLocalStorage(config.uploadDir)

  const docsCol = db.collection('medicaldocuments')
  for await (const doc of docsCol.find({}, { projection: { _id: 1, fileKey: 1, deletedAt: 1 } })) {
    if (!doc.fileKey) continue
    report.files.inspected++
    if (doc.deletedAt) {
      report.files.skippedDeleted++
      continue
    }
    try {
      const bytes = await storage.read(doc.fileKey)
      if (isEncryptedBuffer(bytes)) {
        report.files.alreadyEncrypted++
        continue
      }
      const enc = encryptBuffer(bytes)
      if (!decryptBuffer(enc).equals(bytes)) {
        throw new Error('File round-trip verification failed')
      }
      if (!DRY_RUN) {
        await storage.put(doc.fileKey, enc, 'application/octet-stream')
      }
      report.files.encrypted++
    } catch {
      report.files.failed++
    }
  }

  // Encrypt Supabase pgvector document_chunks.content
  await migratePgvectorChunks()

  console.log(JSON.stringify(report, null, 2))
  await mongoose.disconnect()
  const totalFailed =
    report.files.failed +
    report.pgvectorChunks.failed +
    Object.values(report.collections).reduce((sum, s) => sum + s.failed, 0)
  if (totalFailed > 0) process.exit(1)
}

run().catch((err) => {
  console.error('Migration failed:', err.message)
  process.exit(1)
})
