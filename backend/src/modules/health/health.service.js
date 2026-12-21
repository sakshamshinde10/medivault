import { createHash } from 'node:crypto'
import mongoose from 'mongoose'
import { explain, buildFacts, explainable } from '../../ai/explain/explain.js'
import { AppError, badRequest, conflict as conflictError, notFound } from '../../lib/errors.js'
import { User } from '../auth/user.model.js'
import { Prescription } from '../doctor/doctor.model.js'
import { MedicalDocument, deriveStatus } from '../documents/document.model.js'
import { PatientProfile, profileJson } from '../profile/profile.model.js'
import { Share } from '../sharing/share.model.js'
import { decryptFieldsInDoc } from '../../lib/crypto/fieldEncryption.js'
import { Conflict, conflictJson } from './conflict.model.js'
import {
  conditionsFrom,
  detectDoseConflicts,
  findGaps,
  labSeries,
  medicationsFrom,
  positionOf,
  readable,
  timelineEvents,
} from './derive.js'

const signatureOf = (sides) =>
  createHash('sha1')
    .update(sides.map((s) => `${s.documentId}:${s.value}`).join('|'))
    .digest('hex')

const ageYears = (dob, now = new Date()) => {
  if (!dob) return null
  const d = new Date(`${dob}T00:00:00Z`)
  let age = now.getUTCFullYear() - d.getUTCFullYear()
  if (now < new Date(Date.UTC(now.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))) age -= 1
  return age >= 0 && age < 130 ? age : null
}

/** "Penicillin - rash" -> { substance, reaction }. The reaction is optional. */
export const parseAllergy = (entry, i) => {
  const [substance, ...rest] = entry.split(/\s+-\s+/)
  return {
    id: `al_${i}_${substance.toLowerCase().replace(/\W+/g, '')}`,
    substance: substance.trim(),
    reaction: rest.join(' - ').trim() || null,
    source: 'patient',
  }
}

export function createHealthService({ writer, now = () => new Date() }) {
  const load = (patientId) => MedicalDocument.find({ patientId, deletedAt: null })

  /**
   * Recomputes conflicts from the documents. A decision the patient already made is kept while the
   * documents and values behind it are unchanged; if they change, the flag opens again.
   */
  async function syncConflicts(patientId) {
    const docs = readable(await load(patientId))
    const detected = detectDoseConflicts(docs)
    const existing = await Conflict.find({ patientId })

    for (const found of detected) {
      const signature = signatureOf(found.sides)
      const current = existing.find((c) => c.subject.toLowerCase() === found.subject.toLowerCase())
      if (!current) {
        await Conflict.create({
          patientId,
          kind: 'medicationDose',
          subject: found.subject,
          sides: found.sides,
          signature,
        })
      } else if (current.signature !== signature) {
        Object.assign(current, {
          sides: found.sides,
          signature,
          status: 'open',
          choice: null,
          note: null,
        })
        await current.save()
      }
    }
    const stale = existing.filter(
      (c) => !detected.some((f) => f.subject.toLowerCase() === c.subject.toLowerCase()),
    )
    // One delete each: sanitizeFilter would neutralise an $in operator.
    for (const c of stale) await Conflict.deleteOne({ _id: c._id, patientId })

    // Only the newest document of an open conflict carries the "conflict" status.
    const open = await Conflict.find({ patientId, status: 'open' })
    const flagged = new Set(open.map((c) => c.sides[c.sides.length - 1]?.documentId))
    for (const doc of docs) {
      const want = flagged.has(doc._id)
      if (doc.conflictOpen === want) continue
      doc.conflictOpen = want
      doc.status = deriveStatus(doc)
      await doc.save()
    }
  }

  async function dashboard(patientId) {
    const [all, conflicts, profile, activeShares] = await Promise.all([
      load(patientId).select('title type facility date status fields.key fields.value fields.unit fields.reference fields.state')
        .sort({ date: -1, createdAt: -1 }).lean(),
      Conflict.countDocuments({ patientId, status: 'open' }),
      PatientProfile.findOne({ patientId }).select('gender').lean(),
      Share.countDocuments({ patientId, revokedAt: null, expiresAt: mongoose.trusted({ $gt: now() }),
        $or: [{ qrDoctorId: mongoose.trusted({ $ne: null }) }, { 'grants.0': mongoose.trusted({ $exists: false }) }] }),
    ])
    const docs = readable(all)
    const labs = docs.map((doc) => decryptFieldsInDoc(
      { ...doc, fields: doc.fields.filter((field) => field.key === 'hemoglobin') },
      ['fields[].value', 'fields[].unit', 'fields[].reference'],
    ))
    const hemoglobin = labSeries(labs, { gender: profile?.gender }).find(
      (l) => l.key === 'hemoglobin',
    )
    return {
      counts: {
        documents: docs.length,
        needsReview: docs.filter((d) => ['needsReview', 'conflict'].includes(d.status)).length,
        conflicts,
        gaps: findGaps(docs, now()).length,
      },
      recentDocuments: docs.slice(0, 4).map((d) => ({
        id: d._id,
        title: d.title,
        type: d.type,
        facility: decryptFieldsInDoc({ facility: d.facility }, ['facility']).facility,
        date: d.date,
        status: d.status,
        fieldCount: d.fields.length,
        reviewedCount: d.fields.filter((f) => f.state !== 'extracted').length,
      })),
      hemoglobin: hemoglobin ?? null,
      activeShares,
    }
  }

  async function timeline(patientId) {
    const [all, conflicts, signedRx] = await Promise.all([
      load(patientId),
      Conflict.find({ patientId }),
      Prescription.find({
        patientId,
        status: 'signed',
      }).sort({ signedAt: -1 }),
    ])
    const docs = readable(all)
    const rxEvents = signedRx.map((r) => ({
      id: `rx_${r._id}`,
      documentId: null,
      prescriptionId: r._id,
      date: (r.signedAt ?? r.createdAt).toISOString().slice(0, 10),
      type: 'doctorPrescription',
      title: `Prescription ${r.number} · ${r.doctorName}`,
      facility: r.diagnosis || 'Issued by doctor',
      status: 'confirmed',
      source: 'doctorEntered',
      highlights: [
        ...(r.medicines ?? []).slice(0, 2).map((m) => ({
          key: 'medication',
          value: m.name,
          unit: m.dose || m.strength || null,
        })),
        ...(r.laboratoryTests ?? []).slice(0, 1).map((t) => ({
          key: 'labTest',
          value: t.testName,
          unit: null,
        })),
      ].slice(0, 3),
    }))
    return {
      events: [...timelineEvents(docs), ...rxEvents].sort((a, b) => b.date.localeCompare(a.date)),
      gaps: findGaps(docs, now()),
      conflicts: conflicts.map(conflictJson),
    }
  }

  async function labs(patientId) {
    const [all, profile] = await Promise.all([
      load(patientId),
      PatientProfile.findOne({ patientId }).select('gender'),
    ])
    return labSeries(readable(all), { gender: profile?.gender })
  }

  async function passport(patientId) {
    const [all, conflicts, user, profile] = await Promise.all([
      load(patientId),
      Conflict.find({ patientId }),
      User.findById(patientId),
      PatientProfile.findOne({ patientId }),
    ])
    const docs = readable(all)
    return {
      patient: { name: user.name, email: user.email, patientCode: user.patientCode ?? null },
      profile: profile ? profileJson(profile) : null,
      generatedAt: now().toISOString(),
      allergies: (profile?.allergies ?? []).map(parseAllergy),
      medications: medicationsFrom(docs, conflicts),
      conditions: conditionsFrom(docs),
      labs: labSeries(docs, { gender: profile?.gender }).map((lab) => {
        const latest = lab.readings[lab.readings.length - 1]
        return {
          key: lab.key,
          unit: lab.unit,
          reference: lab.reference,
          latest,
          position: positionOf(latest.value, lab.reference),
        }
      }),
      openFlags: conflicts.filter((c) => c.status === 'open').length,
      documentCount: docs.length,
    }
  }

  async function updateConflict(patientId, conflictId, body) {
    const flag = await Conflict.findOne({ _id: conflictId, patientId })
    if (!flag) throw notFound('Flag not found.')
    if (body.action === 'resolve') {
      const valid = [...flag.sides.map((s) => s.documentId), 'neither']
      if (!valid.includes(body.choice)) throw badRequest('Choose one of the options.', 'BAD_CHOICE')
      Object.assign(flag, { status: 'resolved', choice: body.choice, note: body.note ?? null })
    } else if (body.action === 'dismiss') {
      Object.assign(flag, { status: 'dismissed', choice: null, note: body.note })
    } else {
      Object.assign(flag, { status: 'open', choice: null, note: null })
    }
    await flag.save()
    await syncConflicts(patientId)
    return conflictJson(flag)
  }

  /** A plain-language explanation of one field, in the patient's own record context. */
  async function explainField(patientId, { documentId, fieldId, language }) {
    const doc = await MedicalDocument.findOne({ _id: documentId, patientId })
    if (!doc) throw notFound('Document not found.')
    if (['processing', 'failed'].includes(doc.status)) {
      throw conflictError('This document has not been read yet.', 'NOT_READY')
    }
    const field = doc.fields.find((f) => f.id === fieldId)
    if (!field) throw notFound('Field not found.')
    if (!explainable(field.key))
      throw new AppError(422, 'This item has no explanation.', 'NOT_EXPLAINABLE')

    const profile = await PatientProfile.findOne({ patientId }).select(
      'dateOfBirth gender preferredLanguage',
    )
    const lang = language ?? profile?.preferredLanguage ?? 'en'

    const docs = readable(await load(patientId))
    const lab = labSeries(docs, { gender: profile?.gender }).find((l) => l.key === field.key)
    const numeric = Number(field.value)
    const mine = lab?.readings.find((r) => r.documentId === doc._id)
    const position =
      lab && mine && Number.isFinite(numeric) ? positionOf(mine.value, lab.reference) : null
    const previous = lab ? [...lab.readings].reverse().find((r) => r.date < doc.date) : null

    const dose = field.key === 'dose' || field.key === 'medication'
    const flagged = dose
      ? (await Conflict.find({ patientId, status: 'open' })).find((c) =>
          c.sides.some((s) => s.documentId === doc._id),
        )
      : null

    const facts = buildFacts({
      field,
      doc,
      lab,
      position,
      previous: previous ?? null,
      conflictSides: flagged?.sides,
      age: ageYears(profile?.dateOfBirth, now()),
      gender: profile?.gender,
      language: lang,
    })
    const result = await explain({
      writer,
      facts,
      language: lang,
      fallbackInput: { field, lab, position },
    })
    return { explanation: result.text, source: result.source, language: lang, disclaimer: true }
  }

  return { syncConflicts, dashboard, timeline, labs, passport, updateConflict, explainField }
}
