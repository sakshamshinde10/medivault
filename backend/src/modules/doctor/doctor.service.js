import { enrichReview, reviewMedicine as reviewAgainstCatalogue } from '../medicines/review.js'
import { randomInt } from 'node:crypto'
import mongoose from 'mongoose'
import { conflict, notFound, validationFailed } from '../../lib/errors.js'
import { User } from '../auth/user.model.js'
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

const medicineJson = ({ id, name, strength, form, dose, frequency, duration, instructions }) => ({
  id,
  name,
  strength,
  form,
  dose,
  frequency,
  duration,
  instructions,
})

export function createDoctorService({ shares, external = null, now = () => new Date() }) {
  const today = () => now().toISOString().slice(0, 10)
  const code = (prefix) =>
    `${prefix}-${today().replaceAll('-', '')}-${String(randomInt(10000)).padStart(4, '0')}`

  const audit = (doctorId, share, type, extra = {}) =>
    recordAudit(doctorId, share, type, { ...extra, at: now() })

  /** The doctor's own record, or "not found": another doctor's id is indistinguishable from none. */
  async function own(Model, doctorId, id) {
    const rec = await Model.findOne({ _id: id, doctorId })
    if (!rec) throw notFound('Record not found.')
    return rec
  }

  /** Permission check for a write to an existing record: the share behind it must still be active. */
  const live = (doctorId, rec) => shares.access(doctorId, rec.shareId)

  const identity = ({ share, doctor }) => ({
    doctorId: doctor.id,
    doctorName: doctor.name,
    patientId: share.patientId,
    patientName: share.patientName,
    shareId: share._id,
  })

  async function permittedDocs(share, ids) {
    // Patient ownership AND membership in the share: a doctor can never reference anything else.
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
    shareId: c.shareId,
    patientId: c.patientId,
    patientName: c.patientName,
    doctorName: c.doctorName,
    status: c.status,
    visitDate: c.visitDate,
    complaint: c.complaint,
    observations: c.observations,
    assessment: c.assessment,
    plan: c.plan,
    referencedDocumentIds: c.referencedDocumentIds,
    finalisedAt: iso(c.finalisedAt),
    amendments: c.amendments.map((a) => ({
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
    shareId: r.shareId,
    patientId: r.patientId,
    patientName: r.patientName,
    patientAge: r.patientAge,
    patientGender: r.patientGender,
    doctorName: r.doctorName,
    registrationNumber: r.registrationNumber,
    consultationId: r.consultationId,
    status: r.status,
    diagnosis: r.diagnosis,
    medicines: r.medicines.map(medicineJson),
    advice: r.advice,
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
      // No registry lookup exists in this build, so this is a labelled demonstration status.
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

  // ---- patients & dashboard --------------------------------------------------------------

  async function patients(doctorId) {
    const granted = await Share.find({ 'grants.doctorId': doctorId }).sort({ expiresAt: -1 })
    const byPatient = new Map()
    for (const s of granted) {
      const entry = byPatient.get(s.patientId) ?? {
        patientId: s.patientId,
        patientName: s.patientName,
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
    const counts = await Consultation.aggregate([
      { $match: { doctorId } },
      { $group: { _id: '$patientId', n: { $sum: 1 }, last: { $max: '$visitDate' } } },
    ])
    const stats = new Map(counts.map((c) => [c._id, c]))
    return [...byPatient.values()].map((p) => {
      const active = p.shares.find((s) => s.status === 'active')
      return {
        ...p,
        activeShareId: active?.id ?? null,
        status: active ? 'active' : (p.shares[0]?.status ?? 'expired'),
        consultationCount: stats.get(p.patientId)?.n ?? 0,
        lastVisit: stats.get(p.patientId)?.last ?? null,
      }
    })
  }

  async function dashboard(doctorId) {
    const t = today()
    const [me, granted, consults, drafts, fups, recent, openLabs, patientIds] = await Promise.all([
      profile(doctorId),
      Share.find({ 'grants.doctorId': doctorId }),
      Consultation.find({ doctorId, visitDate: t }).sort({ createdAt: -1 }),
      Prescription.countDocuments({ doctorId, status: 'draft' }),
      FollowUp.find({ doctorId, status: 'scheduled' }).sort({ dueDate: 1 }),
      DoctorAudit.find({ doctorId }).sort({ at: -1 }).limit(8),
      LabOrder.countDocuments({ doctorId, status: inIds(['draft', 'issued']) }),
      DoctorAudit.distinct('patientId', { doctorId, type: 'recordOpened' }),
    ])
    const upcoming = fups.filter((f) => f.dueDate >= t)
    return {
      doctor: { name: me.name, verification: me.verification, specialty: me.specialty },
      counts: {
        activeShares: granted.filter((s) => shares.statusOf(s) === 'active').length,
        todaysConsultations: consults.length,
        patientsAccessed: patientIds.length,
        pendingDraftPrescriptions: drafts,
        upcomingFollowUps: upcoming.length,
        overdueFollowUps: fups.length - upcoming.length,
        openLabOrders: openLabs,
      },
      todaysConsultations: consults.map(consultationJson),
      upcomingFollowUps: upcoming.slice(0, 5).map(followUpJson),
      recentActivity: recent.map(auditJson),
    }
  }

  // ---- patient overview (permission-scoped) ----------------------------------------------

  /** Reference ranges come only from the report itself. None is ever invented. */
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
    const [docs, conflicts, profileDoc, mine] = await Promise.all([
      MedicalDocument.find({ patientId: share.patientId, _id: inIds(share.documentIds) }),
      Conflict.find({ patientId: share.patientId, status: 'open' }),
      share.includeProfile ? PatientProfile.findOne({ patientId: share.patientId }) : null,
      Prescription.find({
        doctorId,
        patientId: share.patientId,
        status: inIds(['signed', 'cancelled', 'superseded']),
      }).sort({ createdAt: -1 }),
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

  /**
   * Decision support for one medicine against what this share lets the doctor see. The check is
   * deterministic; it never changes the prescription and never says a medicine is "safe".
   */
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
    const ctx = await shares.access(doctorId, shareId)
    const { referencedDocumentIds = [], visitDate, ...notes } = body
    await permittedDocs(ctx.share, referencedDocumentIds)
    const c = await Consultation.create({
      ...identity(ctx),
      ...notes,
      referencedDocumentIds,
      visitDate: visitDate ?? today(),
    })
    await audit(doctorId, ctx.share, 'consultationCreated', { refId: c._id })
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
    const { share } = await live(doctorId, c)
    if (c.status !== 'draft') throw conflict('These notes are already finalised.', 'IMMUTABLE')
    if (![c.complaint, c.observations, c.assessment, c.plan].some((t) => t.trim())) {
      throw validationFailed({ complaint: 'Write at least one note before finalising.' })
    }
    c.status = 'finalised'
    c.finalisedAt = now()
    await c.save()
    await audit(doctorId, share, 'consultationFinalised', { refId: c._id })
    return consultationJson(c)
  }

  async function amendConsultation(doctorId, id, { text, reason }) {
    const c = await own(Consultation, doctorId, id)
    const { share } = await live(doctorId, c)
    if (c.status !== 'finalised') {
      throw conflict('Only finalised notes take amendments. Edit the draft instead.', 'NOT_FINAL')
    }
    c.amendments.push({ id: `am_${newId()}`, text, reason, at: now() })
    await c.save()
    await audit(doctorId, share, 'consultationAmended', { refId: c._id })
    return consultationJson(c)
  }

  // ---- prescriptions ---------------------------------------------------------------------

  const withIds = (items = []) => items.map((m) => ({ ...m, id: m.id ?? `i_${newId()}` }))

  async function patientMeta(share) {
    if (!share.includeProfile) return { patientAge: null, patientGender: null }
    const p = await PatientProfile.findOne({ patientId: share.patientId })
    return { patientAge: ageOf(p?.dateOfBirth, now()), patientGender: p?.gender ?? null }
  }

  async function listPrescriptions(doctorId, filter = {}) {
    const q = { ...scope(doctorId, filter), ...(filter.status ? { status: filter.status } : {}) }
    return (await Prescription.find(q).sort({ createdAt: -1 }).limit(200)).map(prescriptionJson)
  }

  async function createPrescription(doctorId, shareId, body) {
    const ctx = await shares.access(doctorId, shareId)
    if (body.consultationId) {
      const c = await Consultation.findOne({ _id: body.consultationId, doctorId, shareId })
      if (!c) throw validationFailed({ consultationId: 'Consultation not found.' })
    }
    const user = await User.findById(doctorId)
    const rx = await Prescription.create({
      ...identity(ctx),
      ...body,
      medicines: withIds(body.medicines),
      number: code('RX'),
      registrationNumber: user?.registrationNumber ?? '',
      ...(await patientMeta(ctx.share)),
    })
    await audit(doctorId, ctx.share, 'prescriptionDrafted', { refId: rx._id, label: rx.number })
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
    const { medicines, ...rest } = body
    Object.assign(rx, rest)
    if (medicines) rx.medicines = withIds(medicines)
    await rx.save()
    return prescriptionJson(rx)
  }

  async function finalisePrescription(doctorId, id) {
    const rx = await own(Prescription, doctorId, id) // only the issuing doctor can find it
    const { share } = await live(doctorId, rx)
    if (rx.status !== 'draft') throw conflict('Only a draft can be finalised.', 'BAD_STATE')
    if (rx.medicines.length === 0)
      throw validationFailed({ medicines: 'Add at least one medicine.' })
    const bad = rx.medicines.findIndex((m) => !m.name || !m.dose || !m.frequency || !m.duration)
    if (bad >= 0) {
      throw validationFailed({
        [`medicines.${bad}`]: 'Every medicine needs a name, dose, frequency and duration.',
      })
    }
    rx.status = 'finalised'
    rx.finalisedAt = now()
    await rx.save()
    await audit(doctorId, share, 'prescriptionFinalised', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function signPrescription(doctorId, id) {
    const rx = await own(Prescription, doctorId, id)
    const { share, doctor } = await live(doctorId, rx)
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
        await audit(doctorId, share, 'prescriptionSuperseded', {
          refId: old._id,
          label: old.number,
        })
      }
    }
    await audit(doctorId, share, 'prescriptionSigned', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function cancelPrescription(doctorId, id, { reason }) {
    const rx = await own(Prescription, doctorId, id)
    // Cancelling is a safety action, so it stays possible after the patient stops sharing.
    const share = await shares.granted(doctorId, rx.shareId)
    if (['cancelled', 'superseded'].includes(rx.status)) {
      throw conflict('This prescription is already closed.', 'BAD_STATE')
    }
    rx.status = 'cancelled'
    rx.cancelledAt = now()
    rx.cancelReason = reason
    await rx.save()
    await audit(doctorId, share, 'prescriptionCancelled', { refId: rx._id, label: rx.number })
    return prescriptionJson(rx)
  }

  async function revisePrescription(doctorId, id) {
    const old = await own(Prescription, doctorId, id)
    const { share } = await live(doctorId, old)
    if (old.status !== 'signed') {
      throw conflict('Only a signed prescription can be revised.', 'BAD_STATE')
    }
    const copy = await Prescription.create({
      doctorId,
      doctorName: old.doctorName,
      patientId: old.patientId,
      patientName: old.patientName,
      shareId: old.shareId,
      number: code('RX'),
      registrationNumber: old.registrationNumber,
      patientAge: old.patientAge,
      patientGender: old.patientGender,
      consultationId: old.consultationId,
      diagnosis: old.diagnosis,
      advice: old.advice,
      medicines: old.medicines.map((m) => ({ ...m.toObject(), id: `i_${newId()}` })),
      supersedesId: old._id,
    })
    await audit(doctorId, share, 'prescriptionDrafted', { refId: copy._id, label: copy.number })
    return prescriptionJson(copy)
  }

  /** Signed prescriptions for the patient's own records. Drafts and finalised copies never leave. */
  async function patientPrescriptions(patientId) {
    const list = await Prescription.find({
      patientId,
      status: inIds(['signed', 'cancelled', 'superseded']),
      signedAt: mongoose.trusted({ $ne: null }),
    }).sort({ signedAt: -1 })
    return list.map((r) => ({
      id: r._id,
      number: r.number,
      status: r.status,
      doctorName: r.doctorName,
      registrationNumber: r.registrationNumber,
      signedAt: iso(r.signedAt),
      diagnosis: r.diagnosis,
      advice: r.advice,
      cancelReason: r.status === 'cancelled' ? r.cancelReason : null,
      medicines: r.medicines.map(medicineJson),
    }))
  }

  /** The data a prescription PDF is built from, for its own doctor or for the patient it is for. */
  async function prescriptionForPdf({ doctorId, patientId }, id) {
    const rx = doctorId
      ? await own(Prescription, doctorId, id)
      : await Prescription.findOne({ _id: id, patientId })
    // A patient only ever gets a signed prescription; the doctor may also print a draft.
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
      clinicName: prof?.clinicName ?? '',
      patientName: rx.patientName,
      signedAt: rx.signedAt,
      signedBy: rx.signedBy,
      diagnosis: rx.diagnosis,
      advice: rx.advice,
      cancelReason: rx.status === 'cancelled' ? rx.cancelReason : null,
      medicines: rx.medicines.map(medicineJson),
    }
  }

  // ---- lab orders ------------------------------------------------------------------------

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

  // ---- follow-ups ------------------------------------------------------------------------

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

  // ---- clinical documents ----------------------------------------------------------------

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

  // ---- audit -----------------------------------------------------------------------------

  async function auditTrail(doctorId, { patientId, type } = {}) {
    const q = { doctorId, ...(patientId ? { patientId } : {}), ...(type ? { type } : {}) }
    return (await DoctorAudit.find(q).sort({ at: -1 }).limit(500)).map(auditJson)
  }

  return {
    profile,
    updateProfile,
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
    prescriptionForPdf,
  }
}
