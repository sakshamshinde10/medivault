import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  decryptBuffer,
  decryptString,
  encryptString,
  isEncryptedBuffer,
  isEncryptedString,
} from '../src/lib/crypto/envelope.js'
import { createKeyManager, resetKeyManager } from '../src/lib/crypto/kms.js'
import { createEncryptedStorage } from '../src/lib/encryptedStorage.js'
import { createLocalStorage } from '../src/lib/storage.js'
import { Consultation, Prescription } from '../src/modules/doctor/doctor.model.js'
import { MedicalDocument } from '../src/modules/documents/document.model.js'
import { clearDb, useTestDb } from './helpers.js'

const keyV1 = randomBytes(32).toString('base64')
const keyV2 = randomBytes(32).toString('base64')

describe('AES-256-GCM envelope encryption', () => {
  it('encrypts and decrypts strings with unique IVs per operation', () => {
    const km = createKeyManager({ env: 'production', activeKeyId: 'v1', masterKey: keyV1 })
    const secret = 'Metformin 500 mg twice daily'
    const c1 = encryptString(secret, km)
    const c2 = encryptString(secret, km)

    expect(isEncryptedString(c1)).toBe(true)
    expect(isEncryptedString(c2)).toBe(true)
    expect(c1).not.toBe(c2) // unique DEK & IV every time
    expect(c1).not.toContain('Metformin')
    expect(decryptString(c1, km)).toBe(secret)
    expect(decryptString(c2, km)).toBe(secret)
  })

  it('is idempotent and never double-encrypts already encrypted values', () => {
    const km = createKeyManager({ env: 'production', activeKeyId: 'v1', masterKey: keyV1 })
    const enc = encryptString('Hemoglobin 10.2 g/dL', km)
    expect(encryptString(enc, km)).toBe(enc)
    expect(decryptString(enc, km)).toBe('Hemoglobin 10.2 g/dL')
  })

  it('rejects tampered ciphertext, wrong keys, and missing keys loudly', () => {
    const km1 = createKeyManager({ env: 'production', activeKeyId: 'v1', masterKey: keyV1 })
    const kmWrong = createKeyManager({ env: 'production', activeKeyId: 'v1', masterKey: keyV2 })
    const kmMissing = createKeyManager({ env: 'production', activeKeyId: 'v1' })

    const enc = encryptString('Penicillin allergy - severe rash', km1)
    expect(() => decryptString(enc, kmWrong)).toThrow()
    expect(() => encryptString('test', kmMissing)).toThrow(/not configured/)

    // Flip a byte inside the base64 envelope payload
    const json = JSON.parse(Buffer.from(enc.slice('__enc1:'.length), 'base64').toString('utf8'))
    const ctBuf = Buffer.from(json.ct, 'base64')
    ctBuf[0] ^= 0xff
    json.ct = ctBuf.toString('base64')
    const tampered = `__enc1:${Buffer.from(JSON.stringify(json), 'utf8').toString('base64')}`
    expect(() => decryptString(tampered, km1)).toThrow()
  })

  it('supports zero-downtime multi-key rotation via ENCRYPTION_PREVIOUS_KEYS', () => {
    const oldKm = createKeyManager({ env: 'production', activeKeyId: 'v1', masterKey: keyV1 })
    const rotatedKm = createKeyManager({
      env: 'production',
      activeKeyId: 'v2',
      masterKey: keyV2,
      previousKeysJson: JSON.stringify({ v1: keyV1 }),
    })

    const oldCt = encryptString('Type 2 Diabetes', oldKm)
    const newCt = encryptString('Hypertension', rotatedKm)
    expect(decryptString(oldCt, rotatedKm)).toBe('Type 2 Diabetes')
    expect(decryptString(newCt, rotatedKm)).toBe('Hypertension')
    expect(() => decryptString(newCt, oldKm)).toThrow()
  })

  it('encrypts binary files at rest and rejects plaintext or tampered buffers', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'mp-enc-'))
    try {
      const inner = createLocalStorage(dir)
      const storage = createEncryptedStorage(inner)
      const rawPdf = Buffer.from('%PDF-1.4\nConfidential Lab Report Hemoglobin 10.2 g/dL\n')

      await storage.put('usr_a/report.pdf', rawPdf, 'application/pdf')
      const onDisk = await readFile(path.join(dir, 'usr_a/report.pdf'))
      expect(isEncryptedBuffer(onDisk)).toBe(true)
      expect(onDisk.toString('utf8')).not.toContain('Hemoglobin')

      const decrypted = await storage.read('usr_a/report.pdf')
      expect(decrypted.equals(rawPdf)).toBe(true)

      const corrupted = Buffer.from(onDisk)
      corrupted[corrupted.length - 1] ^= 0xaa
      expect(() => decryptBuffer(corrupted)).toThrow()
      expect(() => decryptBuffer(rawPdf)).toThrow(/MPENC1/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('raw MongoDB opacity (encrypted at rest)', () => {
  let cleanup
  beforeAll(async () => {
    resetKeyManager()
    cleanup = await useTestDb()
  })
  afterAll(async () => {
    await cleanup()
  })
  beforeEach(clearDb)

  it('stores MedicalDocument, Consultation, and Prescription medical fields as ciphertext in MongoDB', async () => {
    const doc = await MedicalDocument.create({
      patientId: 'usr_pat1',
      title: 'CBC Report',
      type: 'bloodReport',
      facility: 'City Diagnostic Lab',
      date: '2026-03-10',
      fileKey: 'usr_pat1/cbc.pdf',
      fileName: 'cbc.pdf',
      mimeType: 'application/pdf',
      size: 1234,
      sha256: 'abc123',
      sourceText: ['Hemoglobin 10.2 g/dL', 'Platelets 1.8 lakh'],
      fields: [
        {
          id: 'f1',
          key: 'hemoglobin',
          value: '10.2',
          original: '10.2',
          unit: 'g/dL',
          reference: '12-16',
          confidence: 0.9,
          line: 0,
          state: 'extracted',
        },
      ],
    })

    const rawDoc = await mongoose.connection.db
      .collection('medicaldocuments')
      .findOne({ _id: doc._id })
    expect(isEncryptedString(rawDoc.facility)).toBe(true)
    expect(rawDoc.facility).not.toContain('City Diagnostic')
    expect(isEncryptedString(rawDoc.sourceText[0])).toBe(true)
    expect(rawDoc.sourceText[0]).not.toContain('Hemoglobin')
    expect(isEncryptedString(rawDoc.fields[0].value)).toBe(true)

    const fetchedDoc = await MedicalDocument.findById(doc._id)
    expect(fetchedDoc.facility).toBe('City Diagnostic Lab')
    expect(fetchedDoc.sourceText[0]).toBe('Hemoglobin 10.2 g/dL')
    expect(fetchedDoc.fields[0].value).toBe('10.2')

    const cns = await Consultation.create({
      doctorId: 'usr_doc1',
      doctorName: 'Dr. Rao',
      patientId: 'usr_pat1',
      patientName: 'Asha Patil',
      visitDate: '2026-04-01',
      complaint: 'Fatigue and dizziness',
      diagnosis: 'Iron deficiency anaemia',
      plan: 'Iron supplementation and CBC repeat',
    })
    const rawCns = await mongoose.connection.db.collection('consultations').findOne({ _id: cns._id })
    expect(isEncryptedString(rawCns.diagnosis)).toBe(true)
    expect(rawCns.diagnosis).not.toContain('anaemia')
    expect(rawCns.patientName).toBe('Asha Patil') // approved metadata readable

    const rx = await Prescription.create({
      doctorId: 'usr_doc1',
      doctorName: 'Dr. Rao',
      patientId: 'usr_pat1',
      patientName: 'Asha Patil',
      number: 'RX-2026-0001',
      diagnosis: 'Type 2 Diabetes',
      medicines: [{ id: 'm1', name: 'Metformin', dose: '500 mg', frequency: 'Twice daily' }],
      laboratoryTests: [{ id: 't1', testName: 'HbA1c', reason: 'Glycaemic control' }],
    })
    const rawRx = await mongoose.connection.db.collection('prescriptions').findOne({ _id: rx._id })
    expect(isEncryptedString(rawRx.diagnosis)).toBe(true)
    expect(isEncryptedString(rawRx.medicines[0].name)).toBe(true)
    expect(rawRx.medicines[0].name).not.toContain('Metformin')
    expect(isEncryptedString(rawRx.laboratoryTests[0].testName)).toBe(true)
    expect(rawRx.number).toBe('RX-2026-0001') // approved metadata readable

    const fetchedRx = await Prescription.findById(rx._id)
    expect(fetchedRx.diagnosis).toBe('Type 2 Diabetes')
    expect(fetchedRx.medicines[0].name).toBe('Metformin')
    expect(fetchedRx.laboratoryTests[0].testName).toBe('HbA1c')
  })
})
