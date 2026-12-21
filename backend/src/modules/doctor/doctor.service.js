import { randomInt } from 'node:crypto'
import mongoose from 'mongoose'
import { conflict, notFound, validationFailed } from '../../lib/errors.js'
import { User, ensurePatientCode } from '../auth/user.model.js'
import { MedicalDocument } from '../documents/document.model.js'
import { Conflict } from '../health/conflict.model.js'
import {
  conditionsFrom,
  findGaps,
  medicationsFrom,
  parseRange,
  positionOf,
  readable,
  timelineEvents,
} from '../health/derive.js'
import { PatientProfile } from '../profile/profile.model.js'
import { Share } from '../sharing/share.model.js'
import { enrichReview, reviewMedicine as reviewAgainstCatalogue } from '../medicines/review.js'
import { runSmartMedicineReview, suggestLaboratoryTests } from './clinicalAi.js'
import {
  ClinicalDocument,
  Consultation,
  DoctorAudit,
  DoctorProfile,
  FollowUp,
  LabOrder,
  Prescription,
  recordAudit,
} from './doctor.model.js'

const inIds = (ids) => mongoose.trusted({ $in: ids })
const iso = (d) => (d ? new Date(d).toISOString() : null)
const newId = () => Math.random().toString(36).slice(2, 9)
const LAB_KEYS = ['hemoglobin', 'wbc', 'platelets']
const isVerified = (f) => f.state === 'confirmed' || f.state === 'edited'
const sourceOf = (verified) => (verified ? 'patientConfirmed' : 'aiExtracted')
const allVerified = (d) => d.fields.filter((f) => f.value != null).every(isVerified)

const ageOf = (dob, now) => {
  if (!dob) return null
  const [y, m, d] = dob.split('-').map(Number)
  let age = now.getUTCFullYear() - y
  const month = now.getUTCMonth() + 1
  if (month < m || (month === m && now.getUTCDate() < d)) age -= 1
  return age
}

const medicineJson = (m) => ({
  id: m.id,
  name: m.name,
  genericName: m.genericName ?? '',
  brandName: m.brandName ?? '',
  strength: m.strength ?? '',
  form: m.form ?? '',
  dose: m.dose ?? '',
  route: m.route ?? '',
  frequency: m.frequency ?? '',
  duration: m.duration ?? '',
  quantity: m.quantity ?? '',
  instructions: m.instructions ?? '',
})

const labTestJson = (t) => ({
  id: t.id,
  testName: t.testName,
  category: t.category ?? '',
  reason: t.reason ?? '',
  clinicalIndication: t.clinicalIndication ?? '',
  instructions: t.instructions ?? '',
  fastingRequired: Boolean(t.fastingRequired),
  priority: t.priority === 'urgent' ? 'urgent' : 'routine',
})

export function createDoctorService({ shares, external = null, ai = null, now = () => new Date() }) {
  const today = () => now().toISOString().slice(0, 10)
  const code = (prefix) =>
    `${prefix}-${today().replaceAll('-', '')}-${String(randomInt(10000)).padStart(4, '0')}`

  const audit = (doctorId, target, type, extra = {}) =>
    recordAudit(doctorId, target, type, { ...extra, at: now() })

  /** The doctor's own record, or "not found": another doctor's id is indistinguishable from none. */
  async function own(Model, doctorId, id) {
    const rec = await Model.findOne({ _id: id, doctorId })
    if (!rec) throw notFound('Record not found.')
    return rec
  }

  /**
   * Permission check for writes to an existing record. If the record was created under a share,
   * that share must still be active. Direct consultations (no share) only verify the doctor.
   */
  async function live(doctorId, rec) {
    if (rec.shareId) return shares.accessForOwnedWrite(doctorId, rec.shareId)
    const doctor = await shares.doctorOf(doctorId)
    return { share: null, doctor }
  }

  const identity = ({ share, doctor, patient }) => ({
    doctorId: doctor.id,
    doctorName: doctor.name,
    patientId: share ? share.patientId : patient._id,
    patientName: share ? share.patientName : patient.name,
    patientCode: patient?.patientCode ?? null,
    shareId: share ? share._id : null,
  })

  async function resolveDirectTarget(doctorId, { shareId, patientCode }) {
    if (shareId) {
      const ctx = await shares.access(doctorId, shareId)
      const patient = await User.findById(ctx.share.patientId).select('name patientCode')
      return { share: ctx.share, doctor: ctx.doctor, patient }
    }
    const clean = String(patientCode ?? '').trim().toUpperCase()
    if (!clean) {
      throw validationFailed({ patientCode: 'Enter a valid MedPass Patient ID or open a share.' })
    }
    const patient = await User.findOne({ role: 'patient', patientCode: clean }).select('name patientCode')
    if (!patient) throw notFound('No patient found with that MedPass Patient ID.', 'PATIENT_NOT_FOUND')
    const doctor = await shares.doctorOf(doctorId)
    return { share: null, doctor, patient }
  }

  async function permittedDocs(share, ids) {
    if (!ids?.length) return []
    if (!share) {
      throw validationFailed({
        referencedDocumentIds: 'Patient records can only be linked inside an authorised share session.',
      })
    }
    const wanted = [...new Set(ids)]
    if (wanted.some((id) => !share.documentIds.includes(id))) {
      throw validationFailed({ referencedDocumentIds: 'A document is not part of this share.' })
    }
    const docs = await MedicalDocument.find({ patientId: share.patientId, _id: inIds(wanted) })
    if (docs.length !== wanted.length) {
      throw validationFailed({ referencedDocumentIds: 'A document was not found.' })
    }
    return docs
  }

  // ---- presentation ----------------------------------------------------------------------

  const consultationJson = (c) => ({
    id: c._id,
    shareId: c.shareId ?? null,
    patientId: c.patientId,
    patientName: c.patientName,
    patientCode: c.patientCode ?? null,
    doctorName: c.doctorName,
    status: c.status,
    visitDate: c.visitDate,
    complaint: c.complaint ?? '',
    symptoms: c.symptoms ?? '',
    symptomDuration: c.symptomDuration ?? '',
    medicalHistory: c.medicalHistory ?? '',
    knownAllergies: c.knownAllergies ?? '',
    currentMedications: c.currentMedications ?? '',
    observations: c.observations ?? '',
    examinationNotes: c.examinationNotes ?? '',
    diagnosis: c.diagnosis ?? '',
    assessment: c.assessment ?? '',
    plan: c.plan ?? '',
    followUpDate: c.followUpDate ?? '',
    additionalNotes: c.additionalNotes ?? '',
    referencedDocumentIds: c.referencedDocumentIds ?? [],
    finalisedAt: iso(c.finalisedAt),
    amendments: (c.amendments ?? []).map((a) => ({
      id: a.id,
      text: a.text,
      reason: a.reason,
      at: iso(a.at),
    })),
    createdAt: iso(c.createdAt),
    updatedAt: iso(c.updatedAt),
  })

  const prescriptionJson = (r) => ({
    id: r._id,
    number: r.number,
    version: r.version ?? 1,
    shareId: r.shareId ?? null,
    patientId: r.patientId,
    patientName: r.patientName,
    patientCode: r.patientCode ?? null,
    patientAge: r.patientAge,
    patientGender: r.patientGender,
    doctorName: r.doctorName,
    registrationNumber: r.registrationNumber,
    consultationId: r.consultationId,
    status: r.status,
    diagnosis: r.diagnosis ?? '',
    medicines: (r.medicines ?? []).map(medicineJson),
    laboratoryTests: (r.laboratoryTests ?? []).map(labTestJson),
    advice: r.advice ?? '',
    followUpDate: r.followUpDate ?? '',
    finalisedAt: iso(r.finalisedAt),
    signedAt: iso(r.signedAt),
    signedBy: r.signedBy,
    cancelledAt: iso(r.cancelledAt),
    cancelReason: r.cancelReason,
    supersedesId: r.supersedesId,
    supersededById: r.supersededById,
    createdAt: iso(r.createdAt),
    updatedAt: iso(r.updatedAt),
  })

  const labOrderJson = (o) => ({
    id: o._id,
    number: o.number,
    shareId: o.shareId,
    patientId: o.patientId,
    patientName: o.patientName,
    doctorName: o.doctorName,
    consultationId: o.consultationId,
    status: o.status,
    urgency: o.urgency,
    tests: o.tests.map(({ id, name, note }) => ({ id, name, note })),
    clinicalNote: o.clinicalNote,
    issuedAt: iso(o.issuedAt),
    completedAt: iso(o.completedAt),
    cancelledAt: iso(o.cancelledAt),
    resultDocumentId: o.resultDocumentId,
    resultDocumentTitle: o.resultDocumentTitle,
    results: o.results.map(({ key, value, unit, reference, verified, date }) => ({
      key,
      value,
      unit,
      reference,
      verified,
      date,
    })),
    createdAt: iso(o.createdAt),
  })

  const followUpStatus = (f) =>
    f.status !== 'scheduled' ? f.status : f.dueDate < today() ? 'overdue' : 'upcoming'

  const followUpJson = (f) => ({
    id: f._id,
    shareId: f.shareId,
    patientId: f.patientId,
    patientName: f.patientName,
    consultationId: f.consultationId,
    dueDate: f.dueDate,
    reason: f.reason,
    status: followUpStatus(f),
    completedAt: iso(f.completedAt),
    createdAt: iso(f.createdAt),
  })

  const clinicalDocJson = (d) => ({
    id: d._id,
    number: d.number,
    shareId: d.shareId,
    patientId: d.patientId,
    patientName: d.patientName,
    doctorName: d.doctorName,
    kind: d.kind,
    title: d.title,
    recipient: d.recipient,
    body: d.body,
    status: d.status,
    finalisedAt: iso(d.finalisedAt),
    signedAt: iso(d.signedAt),
    createdAt: iso(d.createdAt),
  })

  const auditJson = (a) => ({
    id: a._id,
    type: a.type,
    patientId: a.patientId,
    patientName: a.patientName,
    shareId: a.shareId,
    refId: a.refId,
    label: a.label,
    at: iso(a.at),
  })

  // ---- profile ---------------------------------------------------------------------------

  async function profile(doctorId) {
    const [user, extra] = await Promise.all([
      User.findById(doctorId),
      DoctorProfile.findOne({ doctorId }),
    ])
    if (!user) throw notFound('Account not found.')
    return {
      id: user._id,
      name: user.name,
      email: user.email,
      registrationNumber: user.registrationNumber ?? null,
      specialty: extra?.specialty ?? '',
      qualifications: extra?.qualifications ?? '',
      clinicName: extra?.clinicName ?? '',
      clinicAddress: extra?.clinicAddress ?? '',
      phone: extra?.phone ?? '',
      verification: {
        status: user.registrationNumber ? 'demoVerified' : 'unverified',
        synthetic: true,
        registrationNumber: user.registrationNumber ?? null,
      },
    }
  }

  async function updateProfile(doctorId, body) {
    await DoctorProfile.findOneAndUpdate(
      { doctorId },
      { ...body, doctorId },
      { upsert: true, setDefaultsOnInsert: true, runValidators: true },
    )
    return profile(doctorId)
  }

  // ---- patient identification (identity ONLY — never exposes records without share) -----

  async function identifyPatient(doctorId, rawCode) {
    const clean = String(rawCode ?? '').trim().toUpperCase()
    if (!/^MV-PAT-[A-Z2-9]{8}$/.test(clean)) {
      throw notFound('Enter a valid MedPass Patient ID (MV-PAT-XXXXXXXX).', 'INVALID_PATIENT_ID')
    }
    let user = await User.findOne({ role: 'patient', patientCode: clean }).select(
      'name patientCode',
    )
    if (!user) throw notFound('No patient found with that MedPass Patient ID.', 'PATIENT_NOT_FOUND')
    user = await ensurePatientCode(user)
    const activeShare = await Share.findOne({
      patientId: user._id,
      'grants.doctorId': doctorId,
      revokedAt: null,
      expiresAt: mongoose.trusted({ $gt: now() }),
    }).select('_id expiresAt')
    const consultCount = await Consultation.countDocuments({ doctorId, patientId: user._id })
    return {
      id: user._id,
      patientCode: user.patientCode,
      name: user.name,
      hasAuthorisedAccess: Boolean(activeShare),
      consultationCount: consultCount,
      note: activeShare
        ? 'You have an active share from this patient. Scan the QR code or enter the share code to open their records.'
        : 'No previous medical records are available for this patient. You can start a new consultation.',
    }
  }

  async function searchPatients(doctorId, query) {
    const q = String(query ?? '').trim().toUpperCase()
    if (q.length < 4) return []
    const exact = /^MV-PAT-[A-Z2-9]{8}$/.test(q)
    if (!exact) return [] // require full permanent Patient ID to prevent enumeration
    try {
      return [await identifyPatient(doctorId, q)]
    } catch {
      return []
    }
  }

  // ---- patients & dashboard --------------------------------------------------------------

  async function patients(doctorId, limit) {
    const [granted, consultPatients] = await Promise.all([
      Share.find({ 'grants.doctorId': doctorId })
        .select('patientId patientName documentIds expiresAt revokedAt').sort({ expiresAt: -1 }).lean(),
      Consultation.aggregate([
        { $match: { doctorId } },
        {
          $group: {
            _id: '$patientId',
            patientName: { $last: '$patientName' },
            patientCode: { $last: '$patientCode' },
            n: { $sum: 1 },
            last: { $max: '$visitDate' },
          },
        },
      ]),
    ])
    const byPatient = new Map()
    for (const s of granted) {
      const entry = byPatient.get(s.patientId) ?? {
        patientId: s.patientId,
        patientName: s.patientName,
        patientCode: null,
        shares: [],
      }
      entry.shares.push({
        id: s._id,
        status: shares.statusOf(s),
        expiresAt: iso(s.expiresAt),
        documentCount: s.documentIds.length,
      })
      byPatient.set(s.patientId, entry)
    }
    const stats = new Map(consultPatients.map((c) => [c._id, c]))
    for (const c of consultPatients) {
      if (!byPatient.has(c._id)) {
        byPatient.set(c._id, {
          patientId: c._id,
          patientName: c.patientName,
          patientCode: c.patientCode ?? null,
          shares: [],
        })
      } else if (!byPatient.get(c._id).patientCode && c.patientCode) {
        byPatient.get(c._id).patientCode = c.patientCode
      }
    }
    const ids = [...byPatient.keys()].slice(0, limit)
    if (ids.length > 0) {
      const users = await User.find({ _id: inIds(ids) }).select('patientCode')
      for (const u of users) {
        if (byPatient.has(u._id) && u.patientCode) byPatient.get(u._id).patientCode = u.patientCode
      }
    }
    return ids.map((id) => {
      const p = byPatient.get(id)
      const active = p.shares.find((s) => s.status === 'active')
      return {
        ...p,
        activeShareId: active?.id ?? null,
        status: active ? 'active' : p.shares[0]?.status ?? 'consulted',
        consultationCount: stats.get(p.patientId)?.n ?? 0,
        lastVisit: stats.get(p.patientId)?.last ?? null,
      }
    })
  }

  async function dashboard(doctorId, summary = false) {
    const t = today()
    const recentQuery = Consultation.find({ doctorId }).sort({ visitDate: -1, createdAt: -1 }).limit(5)
    if (summary) recentQuery.select('patientName patientCode visitDate diagnosis complaint status')
    const [
      me,
      granted,
      todaysConsults,
      recentConsults,
      totalConsultations,
      totalPrescriptionsIssued,
      drafts,
      fups,
      recent,
      openLabs,
      patientIds,
      allPatients,
    ] = await Promise.all([
      profile(doctorId),
      summary ? [] : Share.find({ 'grants.doctorId': doctorId }).select('expiresAt revokedAt').lean(),
      summary ? [] : Consultation.find({ doctorId, visitDate: t }).sort({ createdAt: -1 }),
      recentQuery,
      Consultation.countDocuments({ doctorId }),
      Prescription.countDocuments({ doctorId, status: inIds(['signed', 'superseded']) }),
      summary ? 0 : Prescription.countDocuments({ doctorId, status: 'draft' }),
      summary ? [] : FollowUp.find({ doctorId, status: 'scheduled' }).sort({ dueDate: 1 }),
      summary ? [] : DoctorAudit.find({ doctorId }).sort({ at: -1 }).limit(8),
      summary ? 0 : LabOrder.countDocuments({ doctorId, status: inIds(['draft', 'issued']) }),
      summary ? [] : DoctorAudit.distinct('patientId', { doctorId, type: 'recordOpened' }),
      patients(doctorId, 5),
    ])
    const upcoming = fups.filter((f) => f.dueDate >= t)
    const result = {
      doctor: {
        name: me.name,
        registrationNumber: me.registrationNumber,
        specialty: me.specialty,
        clinicName: me.clinicName,
        verification: me.verification,
      },
      counts: {
        activeShares: granted.filter((s) => shares.statusOf(s) === 'active').length,
        todaysConsultations: todaysConsults.length,
        totalConsultations,
        totalPrescriptionsIssued,
        patientsAccessed: patientIds.length,
        pendingDraftPrescriptions: drafts,
        upcomingFollowUps: upcoming.length,
        overdueFollowUps: fups.length - upcoming.length,
        openLabOrders: openLabs,
      },
      recentConsultations: recentConsults.map(consultationJson),
      recentlyAccessedPatients: allPatients.slice(0, 5),
      todaysConsultations: todaysConsults.map(consultationJson),
      upcomingFollowUps: upcoming.slice(0, 5).map(followUpJson),
      recentActivity: recent.map(auditJson),
    }
    if (!summary) return result
    return {
      doctor: result.doctor,
      counts: { totalConsultations, totalPrescriptionsIssued },
      recentConsultations: recentConsults.map((c) => ({
        id: c._id, patientName: c.patientName, patientCode: c.patientCode, visitDate: c.visitDate,
        diagnosis: c.diagnosis, complaint: c.complaint, status: c.status,
      })),
      recentlyAccessedPatients: result.recentlyAccessedPatients.map(({ shares: _shares, ...patient }) => patient),
    }
  }

  // ---- patient overview (permission-scoped) ----------------------------------------------

  function labHistory(docs) {
    return LAB_KEYS.map((key) => {
      const readings = docs
        .flatMap((d) =>
          d.fields
            .filter(
              (f) =>
                f.key === key &&
                f.state !== 'rejected' &&
                f.value != null &&
                Number.isFinite(Number(f.value)),
            )
            .map((f) => {
              const range = parseRange(f.reference)
              return {
                date: d.date,
                value: Number(f.value),
                unit: f.unit,
                reference: f.reference,
                position: range ? positionOf(Number(f.value), range) : null,
                documentId: d._id,
                documentTitle: d.title,
                verified: isVerified(f),
              }
            }),
        )
        .sort((a, b) => a.date.localeCompare(b.date))
      const last = readings.at(-1)
      const prev = readings.at(-2)
      return {
        key,
        readings,
        comparison:
          last && prev && last.unit === prev.unit
            ? { from: prev, to: last, delta: +(last.value - prev.value).toFixed(2) }
            : null,
      }
    }).filter((l) => l.readings.length > 0)
  }

  async function overview(doctorId, shareId) {
    const { share } = await shares.access(doctorId, shareId)
    const [docs, conflicts, profileDoc, mine, patientUser] = await Promise.all([
      MedicalDocument.find({ patientId: share.patientId, _id: inIds(share.documentIds) }),
      Conflict.find({ patientId: share.patientId, status: 'open' }),
      share.includeProfile ? PatientProfile.findOne({ patientId: share.patientId }) : null,
      Prescription.find({
        doctorId,
        patientId: share.patientId,
        status: inIds(['signed', 'cancelled', 'superseded']),
      }).sort({ createdAt: -1 }),
      User.findById(share.patientId).select('patientCode'),
    ])
    const ok = readable(docs).sort((a, b) => b.date.localeCompare(a.date))

    const reported = (name) => ({ name, source: 'patientReported', documentId: null })
    const ownConflicts = conflicts.filter((c) =>
      c.sides.some((s) => share.documentIds.includes(s.documentId)),
    )
    return {
      share: {
        id: share._id,
        patientId: share.patientId,
        patientName: share.patientName,
        patientCode: patientUser?.patientCode ?? null,
        status: shares.statusOf(share),
        expiresAt: iso(share.expiresAt),
        includeTimeline: share.includeTimeline,
        includeProfile: share.includeProfile,
        purpose: share.purpose ?? '',
      },
      patient: profileDoc
        ? {
            age: ageOf(profileDoc.dateOfBirth, now()),
            gender: profileDoc.gender,
            bloodGroup: profileDoc.bloodGroup,
            patientCode: patientUser?.patientCode ?? null,
          }
        : null,
      documents: ok.map((d) => ({
        id: d._id,
        type: d.type,
        title: d.title,
        facility: d.facility,
        date: d.date,
        status: d.status,
      })),
      allergies: (profileDoc?.allergies ?? []).map(reported),
      conditions: [
        ...(profileDoc?.conditions ?? []).map(reported),
        ...conditionsFrom(ok).map((c) => ({
          name: c.name,
          date: c.date,
          documentId: c.documentId,
          documentTitle: c.title,
          source: sourceOf(c.verified),
        })),
      ],
      medications: [
        ...(profileDoc?.medications ?? []).map(reported),
        ...medicationsFrom(ok, ownConflicts).map((m) => ({
          name: m.name,
          doses: m.doses.map((d) => ({ ...d, source: sourceOf(d.verified) })),
          conflict: m.conflict,
          source: 'document',
        })),
      ],
      hospitalisations: [
        ...(profileDoc?.hospitalisations ?? []).map(reported),
        ...ok
          .filter((d) => d.type === 'dischargeSummary')
          .map((d) => ({
            name: d.title,
            date: d.date,
            facility: d.facility,
            documentId: d._id,
            source: sourceOf(allVerified(d)),
          })),
      ],
      dischargeSummaries: ok
        .filter((d) => d.type === 'dischargeSummary')
        .map((d) => ({ id: d._id, title: d.title, date: d.date, facility: d.facility })),
      priorPrescriptions: ok
        .filter((d) => d.type === 'prescription')
        .map((d) => ({
          id: d._id,
          title: d.title,
          date: d.date,
          facility: d.facility,
          prescriber: d.fields.find((f) => f.key === 'prescriber')?.value ?? null,
          source: sourceOf(allVerified(d)),
        })),
      issuedPrescriptions: mine.map(prescriptionJson),
      labs: labHistory(ok),
      timeline: share.includeTimeline ? timelineEvents(ok) : null,
      flags: share.includeTimeline
        ? {
            gaps: findGaps(
              readable(await MedicalDocument.find({ patientId: share.patientId })),
              now(),
            ),
          }
        : null,
    }
  }

  /** Deterministic medicine review (legacy endpoint preserved). */
  async function medicineReview(doctorId, shareId, { medicine, diagnosis, others }) {
    const o = await overview(doctorId, shareId)
    const review = reviewAgainstCatalogue({
      medicine,
      diagnosis,
      others,
      patient: {
        age: o.patient?.age ?? null,
        gender: o.patient?.gender ?? null,
        allergies: o.allergies.map((a) => a.name),
        conditions: o.conditions.map((c) => c.name),
        medications: o.medications.map((m) => m.name),
      },
    })
    return enrichReview(review, {
      external,
      others: [...(others ?? []), ...o.medications.map((m) => m.name)],
    })
  }

  /** Smart Prescription AI review (catalogue + optional external + Gemini). */
  async function smartMedicineReview(
    doctorId,
    { shareId, medicine, medicineDetails, diagnosis, others, patientContext },
  ) {
    let patient = {
      age: null,
      gender: null,
      allergies: [],
      conditions: [],
      medications: [],
    }
    if (shareId) {
      const o = await overview(doctorId, shareId)
      patient = {
        age: o.patient?.age ?? null,
        gender: o.patient?.gender ?? null,
        allergies: o.allergies.map((a) => a.name),
        conditions: o.conditions.map((c) => c.name),
        medications: o.medications.map((m) => m.name),
      }
    } else if (patientContext) {
      patient = {
        age: patientContext.age ?? null,
        gender: patientContext.gender ?? null,
        allergies: patientContext.allergies ?? [],
        conditions: patientContext.conditions ?? [],
        medications: patientContext.medications ?? [],
      }
    }
    return runSmartMedicineReview({
      ai,
      external,
      medicine,
      medicineDetails,
      diagnosis,
      others: others ?? [],
      patient,
    })
  }

  /** AI-assisted laboratory test suggestions based on diagnosis/clinical context. */
  async function labTestSuggestions(_doctorId, body) {
    return suggestLaboratoryTests({ ai, ...body })
  }

  // ---- consultations ---------------------------------------------------------------------

  const scope = (doctorId, { shareId, patientId } = {}) => ({
    doctorId,
    ...(shareId ? { shareId } : {}),
    ...(patientId ? { patientId } : {}),
  })

  async function listConsultations(doctorId, filter) {
    const list = await Consultation.find(scope(doctorId, filter))
      .sort({ visitDate: -1, createdAt: -1 })
      .limit(200)
    return list.map(consultationJson)
  }

  async function createConsultation(doctorId, shareId, body) {
    const ctx = await resolveDirectTarget(doctorId, {
      shareId: shareId ?? body.shareId,
      patientCode: body.patientCode,
    })
    const { referencedDocumentIds = [], visitDate, ...notes } = body
    delete notes.patientCode
    delete notes.shareId
    await permittedDocs(ctx.share, referencedDocumentIds)
    const c = await Consultation.create({
      ...identity(ctx),
      ...notes,
      referencedDocumentIds,
      visitDate: visitDate ?? today(),
    })
    await audit(doctorId, { patientId: c.patientId, patientName: c.patientName, shareId: c.shareId }, 'consultationCreated', { refId: c._id })
    return consultationJson(c)
  }

  async function getConsultation(doctorId, id) {
    return consultationJson(await own(Consultation, doctorId, id))
  }

  async function updateConsultation(doctorId, id, body) {
    const c = await own(Consultation, doctorId, id)
    const { share } = await live(doctorId, c)
    if (c.status !== 'draft') {
      throw conflict('Finalised notes cannot be edited. Add an amendment instead.', 'IMMUTABLE')
    }
    const { referencedDocumentIds, ...notes } = body
    if (referencedDocumentIds) {
      await permittedDocs(share, referencedDocumentIds)
      c.referencedDocumentIds = referencedDocumentIds
    }
    Object.assign(c, notes)
    await c.save()
    return consultationJson(c)
  }

  async function finaliseConsultation(doctorId, id) {
    const c = await own(Consultation, doctorId, id)
    await live(doctorId, c)
    if (c.status !== 'draft') throw conflict('These notes are already finalised.', 'IMMUTABLE')
    const filled = [
      c.complaint,
      c.symptoms,
      c.observations,
      c.examinationNotes,
      c.diagnosis,
      c.assessment,
      c.plan,
    ].some((t) => String(t ?? '').trim())
    if (!filled) {
      throw validationFailed({ complaint: 'Write at least one clinical note before finalising.' })
    }
    c.status = 'finalised'
    c.finalisedAt = now()
    await c.save()
    await audit(doctorId, { patientId: c.patientId, patientName: c.patientName, shareId: c.shareId }, 'consultationFinalised', { refId: c._id })
    return consultationJson(c)
  }

  async function amendConsultation(doctorId, id, { text, reason }) {
    const c = await own(Consultation, doctorId, id)
    await live(doctorId, c)
    if (c.status !== 'finalised') {
      throw conflict('Only finalised notes take amendments. Edit the draft instead.', 'NOT_FINAL')
    }
    c.amendments.push({ id: `am_${newId()}`, text, reason, at: now() })
    await c.save()
    await audit(doctorId, { patientId: c.patientId, patientName: c.patientName, shareId: c.shareId }, 'consultationAmended', { refId: c._id })
    return consultationJson(c)
  }

  // ---- prescriptions ---------------------------------------------------------------------

  const withIds = (items = []) => items.map((m) => ({ ...m, id: m.id ?? `i_${newId()}` }))

  async function patientMeta(share) {
    if (!share?.includeProfile) return { patientAge: null, patientGender: null }
    const p = await PatientProfile.findOne({ patientId: share.patientId })
    return { patientAge: ageOf(p?.dateOfBirth, now()), patientGender: p?.gender ?? null }
  }

  async function listPrescriptions(doctorId, filter = {}) {
    const q = { ...scope(doctorId, filter), ...(filter.status ? { status: filter.status } : {}) }
    return (await Prescription.find(q).sort({ createdAt: -1 }).limit(200)).map(prescriptionJson)
  }

  async function createPrescription(doctorId, shareId, body) {
    let ctx
    if (body.consultationId && !shareId && !body.patientCode) {
      const c = await own(Consultation, doctorId, body.consultationId)
      const { share, doctor } = await live(doctorId, c)
      const patient = await User.findById(c.patientId).select('name patientCode')
      ctx = { share, doctor, patient }
    } else {
      ctx = await resolveDirectTarget(doctorId, {
        shareId: shareId ?? body.shareId,
        patientCode: body.patientCode,
      })
    }
    if (body.consultationId) {
      const c = await Consultation.findOne({
        _id: body.consultationId,
        doctorId,
        patientId: ctx.share ? ctx.share.patientId : ctx.patient._id,
      })
      if (!c) throw validationFailed({ consultationId: 'Consultation not found.' })
    }
    const user = await User.findById(doctorId)
    const { medicines, laboratoryTests, ...rest } = body
    delete rest.patientCode
    delete rest.shareId
    const rx = await Prescription.create({
      ...identity(ctx),
      ...rest,
      medicines: withIds(medicines ?? []),
      laboratoryTests: withIds(laboratoryTests ?? []),
      number: code('RX'),
      version: 1,
      registrationNumber: user?.registrationNumber ?? '',
      ...(await patientMeta(ctx.share)),
    })
    await audit(doctorId, { patientId: rx.patientId, patientName: rx.patientName, shareId: rx.shareId }, 'prescriptionDrafted', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function getPrescription(doctorId, id) {
    return prescriptionJson(await own(Prescription, doctorId, id))
  }

  async function updatePrescription(doctorId, id, body) {
    const rx = await own(Prescription, doctorId, id)
    await live(doctorId, rx)
    if (rx.status !== 'draft') {
      throw conflict(
        'Only drafts can be edited. Revise a signed prescription instead.',
        'IMMUTABLE',
      )
    }
    const { medicines, laboratoryTests, ...rest } = body
    Object.assign(rx, rest)
    if (medicines) {
      const previous = new Map(rx.medicines.map((medicine) => [medicine.id, medicine]))
      rx.medicines = withIds(medicines).map((medicine) => {
        const legacy = previous.get(medicine.id)
        return { ...medicine, route: legacy?.route, quantity: legacy?.quantity }
      })
    }
    if (laboratoryTests) rx.laboratoryTests = withIds(laboratoryTests)
    await rx.save()
    return prescriptionJson(rx)
  }

  async function finalisePrescription(doctorId, id) {
    const rx = await own(Prescription, doctorId, id)
    await live(doctorId, rx)
    if (rx.status !== 'draft') throw conflict('Only a draft can be finalised.', 'BAD_STATE')
    const hasMeds = rx.medicines.length > 0
    const hasTests = (rx.laboratoryTests?.length ?? 0) > 0
    if (!hasMeds && !hasTests) {
      throw validationFailed({
        medicines: 'Add at least one medicine or laboratory test before finalising.',
      })
    }
    const bad = rx.medicines.findIndex((m) => !m.name || !m.dose || !m.frequency || !m.duration)
    if (bad >= 0) {
      throw validationFailed({
        [`medicines.${bad}`]: 'Every medicine needs a name, dose, frequency and duration.',
      })
    }
    rx.status = 'finalised'
    rx.finalisedAt = now()
    await rx.save()
    await audit(doctorId, { patientId: rx.patientId, patientName: rx.patientName, shareId: rx.shareId }, 'prescriptionFinalised', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function signPrescription(doctorId, id) {
    const rx = await own(Prescription, doctorId, id)
    const { doctor } = await live(doctorId, rx)
    if (rx.status !== 'finalised') {
      throw conflict('Finalise the prescription before signing.', 'BAD_STATE')
    }
    rx.status = 'signed'
    rx.signedAt = now()
    rx.signedBy = doctor.name
    await rx.save()
    if (rx.supersedesId) {
      const old = await Prescription.findOne({ _id: rx.supersedesId, doctorId })
      if (old?.status === 'signed') {
        old.status = 'superseded'
        old.supersededById = rx._id
        await old.save()
        await audit(doctorId, { patientId: old.patientId, patientName: old.patientName, shareId: old.shareId }, 'prescriptionSuperseded', {
          refId: old._id,
          label: old.number,
        })
      }
    }
    await audit(doctorId, { patientId: rx.patientId, patientName: rx.patientName, shareId: rx.shareId }, 'prescriptionSigned', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function cancelPrescription(doctorId, id, { reason }) {
    const rx = await own(Prescription, doctorId, id)
    if (rx.shareId) await shares.granted(doctorId, rx.shareId)
    if (['cancelled', 'superseded'].includes(rx.status)) {
      throw conflict('This prescription is already closed.', 'BAD_STATE')
    }
    rx.status = 'cancelled'
    rx.cancelledAt = now()
    rx.cancelReason = reason
    await rx.save()
    await audit(doctorId, { patientId: rx.patientId, patientName: rx.patientName, shareId: rx.shareId }, 'prescriptionCancelled', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function revisePrescription(doctorId, id) {
    const old = await own(Prescription, doctorId, id)
    await live(doctorId, old)
    if (old.status !== 'signed') {
      throw conflict('Only a signed prescription can be revised.', 'BAD_STATE')
    }
    const copy = await Prescription.create({
      doctorId,
      doctorName: old.doctorName,
      patientId: old.patientId,
      patientName: old.patientName,
      patientCode: old.patientCode ?? null,
      shareId: old.shareId,
      number: code('RX'),
      version: (old.version ?? 1) + 1,
      registrationNumber: old.registrationNumber,
      patientAge: old.patientAge,
      patientGender: old.patientGender,
      consultationId: old.consultationId,
      diagnosis: old.diagnosis,
      advice: old.advice,
      followUpDate: old.followUpDate ?? '',
      medicines: old.medicines.map((m) => ({
        ...m.toObject(), id: `i_${newId()}`, route: '', quantity: '',
      })),
      laboratoryTests: (old.laboratoryTests ?? []).map((t) => ({ ...t.toObject(), id: `i_${newId()}` })),
      supersedesId: old._id,
    })
    await audit(doctorId, { patientId: copy.patientId, patientName: copy.patientName, shareId: copy.shareId }, 'prescriptionDrafted', { refId: copy._id, label: copy.number })
    return prescriptionJson(copy)
  }

  // ---- patient-side synchronisation (signed / finalised only, doctorEntered provenance) -

  async function patientPrescriptions(patientId) {
    const [list, consults] = await Promise.all([
      Prescription.find({
        patientId,
        status: inIds(['signed', 'cancelled', 'superseded']),
        signedAt: mongoose.trusted({ $ne: null }),
      }).sort({ signedAt: -1 }),
      Consultation.find({ patientId, status: 'finalised' }).select(
        'visitDate complaint diagnosis assessment plan followUpDate',
      ),
    ])
    const doctorIds = [...new Set(list.map((r) => r.doctorId))]
    const docProfiles =
      doctorIds.length > 0
        ? await DoctorProfile.find({ doctorId: inIds(doctorIds) }).select(
            'doctorId specialty qualifications clinicName clinicAddress phone',
          )
        : []
    const docProfileMap = new Map(docProfiles.map((p) => [p.doctorId, p]))
    const consultMap = new Map(consults.map((c) => [c._id, c]))
    return list.map((r) => {
      const c = r.consultationId ? consultMap.get(r.consultationId) : null
      const dp = docProfileMap.get(r.doctorId)
      return {
        id: r._id,
        number: r.number,
        version: r.version ?? 1,
        status: r.status,
        source: 'doctorEntered',
        doctorName: r.doctorName,
        specialty: dp?.specialty ?? '',
        qualifications: dp?.qualifications ?? '',
        clinicName: dp?.clinicName ?? '',
        clinicAddress: dp?.clinicAddress ?? '',
        registrationNumber: r.registrationNumber,
        signedAt: iso(r.signedAt),
        diagnosis: r.diagnosis,
        advice: r.advice,
        followUpDate: r.followUpDate ?? '',
        cancelReason: r.status === 'cancelled' ? r.cancelReason : null,
        medicines: (r.medicines ?? []).map(medicineJson),
        laboratoryTests: (r.laboratoryTests ?? []).map(labTestJson),
        consultation: c
          ? {
              id: c._id,
              visitDate: c.visitDate,
              complaint: c.complaint ?? '',
              diagnosis: c.diagnosis ?? '',
              assessment: c.assessment ?? '',
              plan: c.plan ?? '',
              followUpDate: c.followUpDate ?? '',
            }
          : null,
      }
    })
  }

  /** Finalised consultations visible to the patient (private drafts & internal notes excluded). */
  async function patientConsultations(patientId, summary = false) {
    const query = Consultation.find({
      patientId,
      status: 'finalised',
    }).sort({ visitDate: -1, finalisedAt: -1 })
    if (summary) query.limit(3).select('doctorName visitDate complaint diagnosis plan finalisedAt')
    const list = await query
    return list.map((c) => ({
      id: c._id,
      source: 'doctorEntered',
      doctorName: c.doctorName,
      visitDate: c.visitDate,
      complaint: c.complaint ?? '',
      diagnosis: c.diagnosis ?? '',
      assessment: c.assessment ?? '',
      plan: c.plan ?? '',
      followUpDate: c.followUpDate ?? '',
      finalisedAt: iso(c.finalisedAt),
      amendments: (c.amendments ?? []).map((a) => ({
        id: a.id,
        text: a.text,
        reason: a.reason,
        at: iso(a.at),
      })),
    }))
  }

  /** Laboratory tests requested inside signed prescriptions (plus legacy issued lab orders). */
  async function patientLabTests(patientId, summary = false) {
    const rxQuery = Prescription.find({
        patientId,
        status: 'signed',
        signedAt: mongoose.trusted({ $ne: null }),
        ...(summary && { 'laboratoryTests.0': mongoose.trusted({ $exists: true }) }),
      }).sort({ signedAt: -1 }).select('number signedAt doctorName laboratoryTests')
    const legacyQuery = LabOrder.find({
        patientId,
        status: inIds(['issued', 'completed']),
      }).sort({ issuedAt: -1 })
    if (summary) {
      rxQuery.limit(5)
      legacyQuery.limit(5).select('number issuedAt doctorName tests clinicalNote urgency status')
    }
    const [signedRx, legacyOrders] = await Promise.all([rxQuery, legacyQuery])
    const fromRx = signedRx.flatMap((rx) =>
      (rx.laboratoryTests ?? []).map((t) => ({
        id: `${rx._id}:${t.id}`,
        prescriptionId: rx._id,
        prescriptionNumber: rx.number,
        doctorName: rx.doctorName,
        requestedAt: iso(rx.signedAt),
        testName: t.testName,
        category: t.category ?? '',
        reason: t.reason ?? '',
        instructions: t.instructions ?? '',
        fastingRequired: Boolean(t.fastingRequired),
        priority: t.priority === 'urgent' ? 'urgent' : 'routine',
        status: 'requested',
        source: 'doctorEntered',
      })),
    )
    const fromOrders = legacyOrders.flatMap((o) =>
      (o.tests ?? []).map((t) => ({
        id: `${o._id}:${t.id}`,
        prescriptionId: null,
        prescriptionNumber: o.number,
        doctorName: o.doctorName,
        requestedAt: iso(o.issuedAt),
        testName: t.name,
        category: '',
        reason: o.clinicalNote ?? '',
        instructions: t.note ?? '',
        fastingRequired: false,
        priority: o.urgency === 'urgent' ? 'urgent' : 'routine',
        status: o.status,
        source: 'doctorEntered',
      })),
    )
    const sorted = [...fromRx, ...fromOrders].sort((a, b) =>
      (b.requestedAt ?? '').localeCompare(a.requestedAt ?? ''),
    )
    return summary ? sorted.slice(0, 5) : sorted
  }

  async function patientNotifications(patientId) {
    const [rx, consults] = await Promise.all([
      Prescription.find({
        patientId,
        status: 'signed',
        signedAt: mongoose.trusted({ $ne: null }),
      })
        .sort({ signedAt: -1 })
        .limit(5),
      Consultation.find({ patientId, status: 'finalised' })
        .sort({ finalisedAt: -1 })
        .limit(5),
    ])
    const items = [
      ...rx.map((r) => ({
        id: `rx:${r._id}`,
        type: (r.laboratoryTests?.length ?? 0) > 0 && r.medicines.length === 0 ? 'labTests' : 'prescription',
        title: r.number,
        doctorName: r.doctorName,
        at: iso(r.signedAt),
        labTestCount: r.laboratoryTests?.length ?? 0,
        medicineCount: r.medicines?.length ?? 0,
      })),
      ...consults.map((c) => ({
        id: `cns:${c._id}`,
        type: 'consultation',
        title: c.diagnosis || c.complaint || 'Consultation',
        doctorName: c.doctorName,
        at: iso(c.finalisedAt ?? c.createdAt),
      })),
    ]
    return items.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, 10)
  }

  async function prescriptionForPdf({ doctorId, patientId }, id) {
    const rx = doctorId
      ? await own(Prescription, doctorId, id)
      : await Prescription.findOne({ _id: id, patientId })
    if (!rx || (!doctorId && !['signed', 'cancelled', 'superseded'].includes(rx.status))) {
      throw notFound('Prescription not found.')
    }
    const prof = await DoctorProfile.findOne({ doctorId: rx.doctorId })
    return {
      id: rx._id,
      number: rx.number,
      status: rx.status,
      doctorName: rx.doctorName,
      registrationNumber: rx.registrationNumber,
      specialty: prof?.specialty ?? '',
      qualifications: prof?.qualifications ?? '',
      clinicName: prof?.clinicName ?? '',
      clinicAddress: prof?.clinicAddress ?? '',
      patientName: rx.patientName,
      patientCode: rx.patientCode ?? null,
      signedAt: rx.signedAt,
      signedBy: rx.signedBy,
      diagnosis: rx.diagnosis,
      advice: rx.advice,
      followUpDate: rx.followUpDate ?? '',
      cancelReason: rx.status === 'cancelled' ? rx.cancelReason : null,
      medicines: (rx.medicines ?? []).map(medicineJson),
      laboratoryTests: (rx.laboratoryTests ?? []).map(labTestJson),
    }
  }

  // ---- legacy lab orders, follow-ups, clinical documents, audit -------------------------

  async function listLabOrders(doctorId, filter) {
    const list = await LabOrder.find(scope(doctorId, filter)).sort({ createdAt: -1 }).limit(200)
    return list.map(labOrderJson)
  }

  async function createLabOrder(doctorId, shareId, body) {
    const ctx = await shares.access(doctorId, shareId)
    const order = await LabOrder.create({
      ...identity(ctx),
      ...body,
      tests: withIds(body.tests),
      number: code('LAB'),
    })
    await audit(doctorId, ctx.share, 'labOrderDrafted', { refId: order._id, label: order.number })
    return labOrderJson(order)
  }

  async function getLabOrder(doctorId, id) {
    return labOrderJson(await own(LabOrder, doctorId, id))
  }

  async function updateLabOrder(doctorId, id, body) {
    const o = await own(LabOrder, doctorId, id)
    await live(doctorId, o)
    if (o.status !== 'draft') throw conflict('Only a draft order can be edited.', 'IMMUTABLE')
    const { tests, ...rest } = body
    Object.assign(o, rest)
    if (tests) o.tests = withIds(tests)
    await o.save()
    return labOrderJson(o)
  }

  async function issueLabOrder(doctorId, id) {
    const o = await own(LabOrder, doctorId, id)
    const { share } = await live(doctorId, o)
    if (o.status !== 'draft') throw conflict('Only a draft can be issued.', 'BAD_STATE')
    if (o.tests.length === 0) throw validationFailed({ tests: 'Add at least one test.' })
    o.status = 'issued'
    o.issuedAt = now()
    await o.save()
    await audit(doctorId, share, 'labOrderIssued', { refId: o._id, label: o.number })
    return labOrderJson(o)
  }

  async function completeLabOrder(doctorId, id, { documentId }) {
    const o = await own(LabOrder, doctorId, id)
    const { share } = await live(doctorId, o)
    if (o.status !== 'issued') throw conflict('Only an issued order can be completed.', 'BAD_STATE')
    const [doc] = await permittedDocs(share, [documentId])
    const results = doc.fields
      .filter((f) => LAB_KEYS.includes(f.key) && f.state !== 'rejected' && f.value != null)
      .map((f) => ({
        key: f.key,
        value: f.value,
        unit: f.unit,
        reference: f.reference,
        verified: isVerified(f),
        date: doc.date,
      }))
    if (doc.type !== 'bloodReport' || results.length === 0) {
      throw validationFailed({ documentId: 'This document has no lab results to attach.' })
    }
    o.status = 'completed'
    o.completedAt = now()
    o.resultDocumentId = doc._id
    o.resultDocumentTitle = doc.title
    o.results = results
    await o.save()
    await audit(doctorId, share, 'labOrderCompleted', { refId: o._id, label: o.number })
    return labOrderJson(o)
  }

  async function cancelLabOrder(doctorId, id) {
    const o = await own(LabOrder, doctorId, id)
    const { share } = await live(doctorId, o)
    if (!['draft', 'issued'].includes(o.status))
      throw conflict('This order is closed.', 'BAD_STATE')
    o.status = 'cancelled'
    o.cancelledAt = now()
    await o.save()
    await audit(doctorId, share, 'labOrderCancelled', { refId: o._id, label: o.number })
    return labOrderJson(o)
  }

  async function listFollowUps(doctorId, filter) {
    const list = await FollowUp.find(scope(doctorId, filter)).sort({ dueDate: 1 }).limit(300)
    return list.map(followUpJson)
  }

  async function createFollowUp(doctorId, shareId, body) {
    const ctx = await shares.access(doctorId, shareId)
    if (body.dueDate < today()) throw validationFailed({ dueDate: 'Choose today or a later date.' })
    const f = await FollowUp.create({ ...identity(ctx), ...body })
    await audit(doctorId, ctx.share, 'followUpCreated', { refId: f._id, label: f.reason })
    return followUpJson(f)
  }

  async function setFollowUp(doctorId, id, status) {
    const f = await own(FollowUp, doctorId, id)
    const { share } = await live(doctorId, f)
    if (f.status !== 'scheduled') throw conflict('This follow-up is already closed.', 'BAD_STATE')
    f.status = status
    if (status === 'completed') f.completedAt = now()
    await f.save()
    await audit(
      doctorId,
      share,
      status === 'completed' ? 'followUpCompleted' : 'followUpCancelled',
      { refId: f._id, label: f.reason },
    )
    return followUpJson(f)
  }

  async function listClinicalDocs(doctorId, filter) {
    const list = await ClinicalDocument.find(scope(doctorId, filter))
      .sort({ createdAt: -1 })
      .limit(200)
    return list.map(clinicalDocJson)
  }

  async function createClinicalDoc(doctorId, shareId, body) {
    const ctx = await shares.access(doctorId, shareId)
    const d = await ClinicalDocument.create({ ...identity(ctx), ...body, number: code('DOC') })
    return clinicalDocJson(d)
  }

  async function updateClinicalDoc(doctorId, id, body) {
    const d = await own(ClinicalDocument, doctorId, id)
    await live(doctorId, d)
    if (d.status !== 'draft') throw conflict('Only a draft can be edited.', 'IMMUTABLE')
    Object.assign(d, body)
    await d.save()
    return clinicalDocJson(d)
  }

  async function advanceClinicalDoc(doctorId, id, to) {
    const d = await own(ClinicalDocument, doctorId, id)
    const { share } = await live(doctorId, d)
    const from = { finalised: 'draft', signed: 'finalised' }[to]
    if (d.status !== from) throw conflict(`Only a ${from} document can become ${to}.`, 'BAD_STATE')
    d.status = to
    if (to === 'finalised') d.finalisedAt = now()
    else d.signedAt = now()
    await d.save()
    await audit(doctorId, share, 'documentGenerated', { refId: d._id, label: `${d.title} (${to})` })
    return clinicalDocJson(d)
  }

  async function cancelClinicalDoc(doctorId, id) {
    const d = await own(ClinicalDocument, doctorId, id)
    const { share } = await live(doctorId, d)
    if (d.status === 'cancelled') throw conflict('Already cancelled.', 'BAD_STATE')
    d.status = 'cancelled'
    d.cancelledAt = now()
    await d.save()
    await audit(doctorId, share, 'documentGenerated', {
      refId: d._id,
      label: `${d.title} (cancelled)`,
    })
    return clinicalDocJson(d)
  }

  async function auditTrail(doctorId, { patientId, type } = {}) {
    const q = { doctorId, ...(patientId ? { patientId } : {}), ...(type ? { type } : {}) }
    return (await DoctorAudit.find(q).sort({ at: -1 }).limit(500)).map(auditJson)
  }

  return {
    profile,
    updateProfile,
    identifyPatient,
    searchPatients,
    patients,
    dashboard,
    overview,
    listConsultations,
    createConsultation,
    getConsultation,
    updateConsultation,
    finaliseConsultation,
    amendConsultation,
    listPrescriptions,
    createPrescription,
    getPrescription,
    updatePrescription,
    finalisePrescription,
    signPrescription,
    cancelPrescription,
    revisePrescription,
    patientPrescriptions,
    patientConsultations,
    patientLabTests,
    patientNotifications,
    listLabOrders,
    createLabOrder,
    getLabOrder,
    updateLabOrder,
    issueLabOrder,
    completeLabOrder,
    cancelLabOrder,
    listFollowUps,
    createFollowUp,
    setFollowUp,
    listClinicalDocs,
    createClinicalDoc,
    updateClinicalDoc,
    advanceClinicalDoc,
    cancelClinicalDoc,
    auditTrail,
    medicineReview,
    smartMedicineReview,
    labTestSuggestions,
    prescriptionForPdf,
  }
}
