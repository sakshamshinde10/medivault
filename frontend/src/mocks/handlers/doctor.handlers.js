import { db } from '@/mocks/fixtures'
import { conditionsFrom, documentsOf, medicationsFrom } from '@/mocks/fixtures/derive'
import { findUserById } from '@/mocks/fixtures/users'
import { ApiError } from './ApiError'
import { audit } from './audit'
import { reviewMedicine, searchMedicines } from '@/mocks/fixtures/medicines/review'
import { register } from './router'
import { allShares, grantedShare, requireActive, requireRole, statusOf } from './sharing.handlers'
import { profileOf } from './profile.handlers'
import { gate } from './viewingContext'

/*
 * Mock of the doctor workspace API. Same endpoints, same rules and same error codes as
 * backend/src/modules/doctor, so the UI behaves identically against either.
 */
const today = () => new Date().toISOString().slice(0, 10)
const now = () => new Date().toISOString()
const rid = (prefix) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`
const code = (prefix) =>
  `${prefix}-${today().replaceAll('-', '')}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`
const LAB_KEYS = ['hemoglobin', 'wbc', 'platelets']
const verified = (f) => f.state === 'confirmed' || f.state === 'edited'
const sourceOf = (ok) => (ok ? 'patientConfirmed' : 'aiExtracted')
const allVerified = (d) => d.fields.filter((f) => f.value !== null).every(verified)

const doctorOf = (auth) => requireRole(auth, 'doctor')

/** The single permission gate: redeemed, not revoked, not expired. */
const access = (auth, shareId) => {
  const doctor = doctorOf(auth)
  const share = grantedShare(doctor, shareId)
  requireActive(share)
  gate(share)
  return { doctor, share }
}

const own = (list, doctor, id) => {
  const rec = list.find((r) => r.id === id && r.doctorId === doctor.id)
  if (!rec) throw new ApiError(404, 'Record not found.', 'NOT_FOUND')
  return rec
}
const live = (auth, rec) => access(auth, rec.shareId)

const identity = ({ doctor, share }) => ({
  doctorId: doctor.id,
  doctorName: doctor.name,
  patientId: share.patientId,
  patientName: share.patientName,
  shareId: share.id,
})

const conflict = (message, code = 'BAD_STATE') => new ApiError(409, message, code)
const invalid = (details) => new ApiError(422, 'Some fields are not valid.', 'VALIDATION', details)

const permittedDocs = (share, ids) => {
  const wanted = [...new Set(ids)]
  if (wanted.some((id) => !share.documentIds.includes(id))) {
    throw invalid({ referencedDocumentIds: 'A document is not part of this share.' })
  }
  const docs = documentsOf(share.patientId).filter((d) => wanted.includes(d.id))
  if (docs.length !== wanted.length) {
    throw invalid({ referencedDocumentIds: 'A document was not found.' })
  }
  return docs
}

const followStatus = (f) =>
  f.status !== 'scheduled' ? f.status : f.dueDate < today() ? 'overdue' : 'upcoming'
const withIds = (items = []) => items.map((m) => ({ ...m, id: m.id ?? rid('i') }))
const scoped = (list, doctor, query) =>
  list.filter(
    (r) =>
      r.doctorId === doctor.id &&
      (!query.shareId || r.shareId === query.shareId) &&
      (!query.patientId || r.patientId === query.patientId),
  )

const ageOf = (dob) => {
  if (!dob) return null
  const d = new Date(dob)
  const t = new Date()
  let age = t.getFullYear() - d.getFullYear()
  if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) age -= 1
  return age
}

// ---- profile, patients, dashboard ---------------------------------------------------------

const profile = (doctor) => {
  const user = findUserById(doctor.id)
  const extra = db.doctorProfiles[doctor.id] ?? {}
  return {
    id: doctor.id,
    name: user.name,
    email: user.email,
    registrationNumber: user.registrationNumber ?? null,
    specialty: extra.specialty ?? '',
    qualifications: extra.qualifications ?? '',
    clinicName: extra.clinicName ?? '',
    clinicAddress: extra.clinicAddress ?? '',
    phone: extra.phone ?? '',
    // Labelled demonstration status: no medical-council lookup exists in this build.
    verification: {
      status: user.registrationNumber ? 'demoVerified' : 'unverified',
      synthetic: true,
      registrationNumber: user.registrationNumber ?? null,
    },
  }
}

register('GET', '/doctor/profile', ({ auth }) => profile(doctorOf(auth)))
register('PUT', '/doctor/profile', ({ auth, body }) => {
  const doctor = doctorOf(auth)
  db.doctorProfiles[doctor.id] = { ...db.doctorProfiles[doctor.id], ...body }
  return profile(doctor)
})

register('GET', '/doctor/patients', ({ auth }) => {
  const doctor = doctorOf(auth)
  const granted = allShares().filter((s) => (db.grantsByDoctor[doctor.id] ?? []).includes(s.id))
  const byPatient = new Map()
  for (const s of granted.sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))) {
    const entry = byPatient.get(s.patientId) ?? {
      patientId: s.patientId,
      patientName: s.patientName,
      shares: [],
    }
    entry.shares.push({
      id: s.id,
      status: statusOf(s),
      expiresAt: s.expiresAt,
      documentCount: s.documentIds.length,
    })
    byPatient.set(s.patientId, entry)
  }
  return [...byPatient.values()].map((p) => {
    const active = p.shares.find((s) => s.status === 'active')
    const mine = db.consultations.filter(
      (c) => c.doctorId === doctor.id && c.patientId === p.patientId,
    )
    return {
      ...p,
      activeShareId: active?.id ?? null,
      status: active ? 'active' : (p.shares[0]?.status ?? 'expired'),
      consultationCount: mine.length,
      lastVisit:
        mine
          .map((c) => c.visitDate)
          .sort()
          .at(-1) ?? null,
    }
  })
})

register('GET', '/doctor/dashboard', ({ auth }) => {
  const doctor = doctorOf(auth)
  const t = today()
  const me = profile(doctor)
  const mine = (list) => list.filter((r) => r.doctorId === doctor.id)
  const fups = mine(db.followUps).filter((f) => f.status === 'scheduled')
  const upcoming = fups
    .filter((f) => f.dueDate >= t)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const trail = mine(db.doctorAudit)
  const consults = mine(db.consultations).filter((c) => c.visitDate === t)
  return {
    doctor: { name: me.name, verification: me.verification, specialty: me.specialty },
    counts: {
      activeShares: allShares().filter(
        (s) => (db.grantsByDoctor[doctor.id] ?? []).includes(s.id) && statusOf(s) === 'active',
      ).length,
      todaysConsultations: consults.length,
      patientsAccessed: new Set(
        trail.filter((a) => a.type === 'recordOpened').map((a) => a.patientId),
      ).size,
      pendingDraftPrescriptions: mine(db.prescriptions).filter((r) => r.status === 'draft').length,
      upcomingFollowUps: upcoming.length,
      overdueFollowUps: fups.length - upcoming.length,
      openLabOrders: mine(db.labOrders).filter((o) => ['draft', 'issued'].includes(o.status))
        .length,
    },
    todaysConsultations: consults,
    upcomingFollowUps: upcoming.slice(0, 5).map((f) => ({ ...f, status: followStatus(f) })),
    recentActivity: [...trail].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8),
  }
})

register('GET', '/doctor/audit', ({ auth, query }) => {
  const doctor = doctorOf(auth)
  return db.doctorAudit
    .filter(
      (a) =>
        a.doctorId === doctor.id &&
        (!query.patientId || a.patientId === query.patientId) &&
        (!query.type || a.type === query.type),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 500)
})

// ---- overview --------------------------------------------------------------------------------

const parseRange = (text) => {
  const m = /(\d+(?:\.\d+)?)\s*[-–—]+\s*(\d+(?:\.\d+)?)/.exec(text ?? '')
  return m && Number(m[1]) < Number(m[2]) ? { low: Number(m[1]), high: Number(m[2]) } : null
}

const labHistory = (docs) =>
  LAB_KEYS.map((key) => {
    const readings = docs
      .flatMap((d) =>
        d.fields
          .filter(
            (f) =>
              f.key === key &&
              f.state !== 'rejected' &&
              f.value !== null &&
              Number.isFinite(Number(f.value)),
          )
          .map((f) => {
            const range = parseRange(f.reference)
            const value = Number(f.value)
            return {
              date: d.date,
              value,
              unit: f.unit,
              reference: f.reference,
              position: range
                ? value < range.low
                  ? 'below'
                  : value > range.high
                    ? 'above'
                    : 'within'
                : null,
              documentId: d.id,
              documentTitle: d.title,
              verified: verified(f),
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

const overviewOf = ({ auth, params }) => {
  const { doctor, share } = access(auth, params.shareId)
  const docs = documentsOf(share.patientId)
    .filter((d) => share.documentIds.includes(d.id) && d.status !== 'failed')
    .sort((a, b) => b.date.localeCompare(a.date))
  const prof = share.includeProfile ? profileOf(share.patientId) : null
  const reported = (name) => ({ name, source: 'patientReported', documentId: null })
  const conflicts = (db.conflictsByPatient[share.patientId] ?? []).filter((c) =>
    c.sides.some((s) => share.documentIds.includes(s.documentId)),
  )
  const mine = db.prescriptions.filter(
    (r) =>
      r.doctorId === doctor.id &&
      r.patientId === share.patientId &&
      ['signed', 'cancelled', 'superseded'].includes(r.status),
  )
  return {
    share: {
      id: share.id,
      patientId: share.patientId,
      patientName: share.patientName,
      status: statusOf(share),
      expiresAt: share.expiresAt,
      includeTimeline: share.includeTimeline,
      includeProfile: Boolean(share.includeProfile),
      purpose: share.purpose ?? '',
    },
    patient: prof
      ? { age: ageOf(prof.dateOfBirth), gender: prof.gender, bloodGroup: prof.bloodGroup }
      : null,
    documents: docs.map(({ id, type, title, facility, date, status }) => ({
      id,
      type,
      title,
      facility,
      date,
      status,
    })),
    allergies: (prof?.allergies ?? []).map(reported),
    conditions: [
      ...(prof?.conditions ?? []).map(reported),
      ...conditionsFrom(docs).map((c) => ({
        name: c.name,
        date: c.date,
        documentId: c.documentId,
        documentTitle: c.title,
        source: sourceOf(c.verified),
      })),
    ],
    medications: [
      ...(prof?.medications ?? []).map(reported),
      ...medicationsFrom(docs, conflicts).map((m) => ({
        name: m.name,
        doses: m.doses.map((d) => ({ ...d, source: sourceOf(d.verified) })),
        conflict: m.conflict,
        source: 'document',
      })),
    ],
    hospitalisations: [
      ...(prof?.hospitalisations ?? []).map(reported),
      ...docs
        .filter((d) => d.type === 'dischargeSummary')
        .map((d) => ({
          name: d.title,
          date: d.date,
          facility: d.facility,
          documentId: d.id,
          source: sourceOf(allVerified(d)),
        })),
    ],
    dischargeSummaries: docs
      .filter((d) => d.type === 'dischargeSummary')
      .map(({ id, title, date, facility }) => ({ id, title, date, facility })),
    priorPrescriptions: docs
      .filter((d) => d.type === 'prescription')
      .map((d) => ({
        id: d.id,
        title: d.title,
        date: d.date,
        facility: d.facility,
        prescriber: d.fields.find((f) => f.key === 'prescriber')?.value ?? null,
        source: sourceOf(allVerified(d)),
      })),
    issuedPrescriptions: mine,
    labs: labHistory(docs),
    timeline: share.includeTimeline
      ? docs.map((d) => ({
          id: d.id,
          documentId: d.id,
          date: d.date,
          type: d.type,
          title: d.title,
          facility: d.facility,
          status: d.status,
        }))
      : null,
    flags: share.includeTimeline ? { gaps: db.flagsByPatient[share.patientId]?.gaps ?? [] } : null,
  }
}
register('GET', '/doctor/shares/:shareId/overview', overviewOf)

register('GET', '/doctor/medicines', ({ auth, query }) => {
  doctorOf(auth)
  return searchMedicines(String(query.q ?? '').slice(0, 60))
})

register('POST', '/doctor/shares/:shareId/medicine-review', ({ auth, params, body }) => {
  const o = overviewOf({ auth, params })
  return reviewMedicine({
    medicine: String(body.medicine ?? ''),
    diagnosis: body.diagnosis,
    others: body.others ?? [],
    patient: {
      age: o.patient?.age ?? null,
      gender: o.patient?.gender ?? null,
      allergies: o.allergies.map((a) => a.name),
      conditions: o.conditions.map((c) => c.name),
      medications: o.medications.map((m) => m.name),
    },
  })
})

// ---- consultations ---------------------------------------------------------------------------

register('GET', '/doctor/consultations', ({ auth, query }) =>
  scoped(db.consultations, doctorOf(auth), query).sort(
    (a, b) => b.visitDate.localeCompare(a.visitDate) || b.createdAt.localeCompare(a.createdAt),
  ),
)

register('POST', '/doctor/shares/:shareId/consultations', ({ auth, params, body }) => {
  const ctx = access(auth, params.shareId)
  const ids = body.referencedDocumentIds ?? []
  permittedDocs(ctx.share, ids)
  const c = {
    id: rid('cns'),
    ...identity(ctx),
    status: 'draft',
    visitDate: body.visitDate ?? today(),
    complaint: body.complaint ?? '',
    observations: body.observations ?? '',
    assessment: body.assessment ?? '',
    plan: body.plan ?? '',
    referencedDocumentIds: ids,
    finalisedAt: null,
    amendments: [],
    createdAt: now(),
    updatedAt: now(),
  }
  db.consultations.push(c)
  audit(ctx.doctor.id, ctx.share, 'consultationCreated', { refId: c.id })
  return c
})

register('GET', '/doctor/consultations/:id', ({ auth, params }) =>
  own(db.consultations, doctorOf(auth), params.id),
)

register('PATCH', '/doctor/consultations/:id', ({ auth, params, body }) => {
  const c = own(db.consultations, doctorOf(auth), params.id)
  const { share } = live(auth, c)
  if (c.status !== 'draft') {
    throw conflict('Finalised notes cannot be edited. Add an amendment instead.', 'IMMUTABLE')
  }
  if (body.referencedDocumentIds) permittedDocs(share, body.referencedDocumentIds)
  Object.assign(c, body, { updatedAt: now() })
  return c
})

register('POST', '/doctor/consultations/:id/finalise', ({ auth, params }) => {
  const c = own(db.consultations, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, c)
  if (c.status !== 'draft') throw conflict('These notes are already finalised.', 'IMMUTABLE')
  if (![c.complaint, c.observations, c.assessment, c.plan].some((t) => t.trim())) {
    throw invalid({ complaint: 'Write at least one note before finalising.' })
  }
  c.status = 'finalised'
  c.finalisedAt = now()
  audit(doctor.id, share, 'consultationFinalised', { refId: c.id })
  return c
})

register('POST', '/doctor/consultations/:id/amendments', ({ auth, params, body }) => {
  const c = own(db.consultations, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, c)
  if (c.status !== 'finalised') {
    throw conflict('Only finalised notes take amendments. Edit the draft instead.', 'NOT_FINAL')
  }
  if (!body.text?.trim() || !body.reason?.trim()) {
    throw invalid({ text: 'Write the correction and the reason.' })
  }
  c.amendments.push({
    id: rid('am'),
    text: body.text.trim(),
    reason: body.reason.trim(),
    at: now(),
  })
  audit(doctor.id, share, 'consultationAmended', { refId: c.id })
  return c
})

// ---- prescriptions ---------------------------------------------------------------------------

register('GET', '/doctor/prescriptions', ({ auth, query }) =>
  scoped(db.prescriptions, doctorOf(auth), query)
    .filter((r) => !query.status || r.status === query.status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
)

register('POST', '/doctor/shares/:shareId/prescriptions', ({ auth, params, body }) => {
  const ctx = access(auth, params.shareId)
  if (!body.medicines?.length) throw invalid({ medicines: 'Add at least one medicine.' })
  const prof = ctx.share.includeProfile ? profileOf(ctx.share.patientId) : null
  const user = findUserById(ctx.doctor.id)
  const rx = {
    id: rid('rx'),
    number: code('RX'),
    ...identity(ctx),
    registrationNumber: user?.registrationNumber ?? '',
    patientAge: prof ? ageOf(prof.dateOfBirth) : null,
    patientGender: prof?.gender ?? null,
    consultationId: body.consultationId ?? null,
    status: 'draft',
    diagnosis: body.diagnosis ?? '',
    medicines: withIds(body.medicines),
    advice: body.advice ?? '',
    finalisedAt: null,
    signedAt: null,
    signedBy: null,
    cancelledAt: null,
    cancelReason: null,
    supersedesId: null,
    supersededById: null,
    createdAt: now(),
    updatedAt: now(),
  }
  db.prescriptions.push(rx)
  audit(ctx.doctor.id, ctx.share, 'prescriptionDrafted', { refId: rx.id, label: rx.number })
  return rx
})

register('GET', '/doctor/prescriptions/:id', ({ auth, params }) =>
  own(db.prescriptions, doctorOf(auth), params.id),
)

register('PATCH', '/doctor/prescriptions/:id', ({ auth, params, body }) => {
  const rx = own(db.prescriptions, doctorOf(auth), params.id)
  live(auth, rx)
  if (rx.status !== 'draft') {
    throw conflict('Only drafts can be edited. Revise a signed prescription instead.', 'IMMUTABLE')
  }
  const { medicines, ...rest } = body
  Object.assign(rx, rest, { updatedAt: now() })
  if (medicines) rx.medicines = withIds(medicines)
  return rx
})

register('POST', '/doctor/prescriptions/:id/finalise', ({ auth, params }) => {
  const rx = own(db.prescriptions, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, rx)
  if (rx.status !== 'draft') throw conflict('Only a draft can be finalised.')
  if (rx.medicines.length === 0) throw invalid({ medicines: 'Add at least one medicine.' })
  const bad = rx.medicines.findIndex((m) => !m.name || !m.dose || !m.frequency || !m.duration)
  if (bad >= 0) {
    throw invalid({
      [`medicines.${bad}`]: 'Every medicine needs a name, dose, frequency and duration.',
    })
  }
  rx.status = 'finalised'
  rx.finalisedAt = now()
  audit(doctor.id, share, 'prescriptionFinalised', { refId: rx.id, label: rx.number })
  return rx
})

register('POST', '/doctor/prescriptions/:id/sign', ({ auth, params }) => {
  const rx = own(db.prescriptions, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, rx)
  if (rx.status !== 'finalised') throw conflict('Finalise the prescription before signing.')
  rx.status = 'signed'
  rx.signedAt = now()
  rx.signedBy = doctor.name
  const old = rx.supersedesId && db.prescriptions.find((r) => r.id === rx.supersedesId)
  if (old?.status === 'signed') {
    old.status = 'superseded'
    old.supersededById = rx.id
    audit(doctor.id, share, 'prescriptionSuperseded', { refId: old.id, label: old.number })
  }
  audit(doctor.id, share, 'prescriptionSigned', { refId: rx.id, label: rx.number })
  return rx
})

register('POST', '/doctor/prescriptions/:id/cancel', ({ auth, params, body }) => {
  const doctor = doctorOf(auth)
  const rx = own(db.prescriptions, doctor, params.id)
  // Cancelling is a safety action: still possible after the patient stops sharing.
  const share = grantedShare(doctor, rx.shareId)
  if (['cancelled', 'superseded'].includes(rx.status))
    throw conflict('This prescription is closed.')
  if (!body.reason?.trim()) throw invalid({ reason: 'Say why you are cancelling.' })
  rx.status = 'cancelled'
  rx.cancelledAt = now()
  rx.cancelReason = body.reason.trim()
  audit(doctor.id, share, 'prescriptionCancelled', { refId: rx.id, label: rx.number })
  return rx
})

register('POST', '/doctor/prescriptions/:id/revise', ({ auth, params }) => {
  const old = own(db.prescriptions, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, old)
  if (old.status !== 'signed') throw conflict('Only a signed prescription can be revised.')
  const copy = {
    ...structuredClone(old),
    id: rid('rx'),
    number: code('RX'),
    status: 'draft',
    medicines: old.medicines.map((m) => ({ ...m, id: rid('i') })),
    finalisedAt: null,
    signedAt: null,
    signedBy: null,
    cancelledAt: null,
    cancelReason: null,
    supersedesId: old.id,
    supersededById: null,
    createdAt: now(),
    updatedAt: now(),
  }
  db.prescriptions.push(copy)
  audit(doctor.id, share, 'prescriptionDrafted', { refId: copy.id, label: copy.number })
  return copy
})

// What the patient sees: signed (and later cancelled or superseded) prescriptions only.
register('GET', '/patient/prescriptions', ({ auth }) => {
  const user = requireRole(auth, 'patient')
  return db.prescriptions
    .filter((r) => r.patientId === user.id && r.signedAt)
    .sort((a, b) => b.signedAt.localeCompare(a.signedAt))
    .map(
      ({
        id,
        number,
        status,
        doctorName,
        registrationNumber,
        signedAt,
        diagnosis,
        advice,
        cancelReason,
        medicines,
      }) => ({
        id,
        number,
        status,
        doctorName,
        registrationNumber,
        signedAt,
        diagnosis,
        advice,
        cancelReason: status === 'cancelled' ? cancelReason : null,
        medicines,
      }),
    )
})

// ---- lab orders ------------------------------------------------------------------------------

register('GET', '/doctor/lab-orders', ({ auth, query }) =>
  scoped(db.labOrders, doctorOf(auth), query).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  ),
)

register('POST', '/doctor/shares/:shareId/lab-orders', ({ auth, params, body }) => {
  const ctx = access(auth, params.shareId)
  if (!body.tests?.length) throw invalid({ tests: 'Add at least one test.' })
  const order = {
    id: rid('lab'),
    number: code('LAB'),
    ...identity(ctx),
    consultationId: body.consultationId ?? null,
    status: 'draft',
    urgency: body.urgency ?? 'routine',
    tests: withIds(body.tests),
    clinicalNote: body.clinicalNote ?? '',
    issuedAt: null,
    completedAt: null,
    cancelledAt: null,
    resultDocumentId: null,
    resultDocumentTitle: null,
    results: [],
    createdAt: now(),
  }
  db.labOrders.push(order)
  audit(ctx.doctor.id, ctx.share, 'labOrderDrafted', { refId: order.id, label: order.number })
  return order
})

register('GET', '/doctor/lab-orders/:id', ({ auth, params }) =>
  own(db.labOrders, doctorOf(auth), params.id),
)

register('PATCH', '/doctor/lab-orders/:id', ({ auth, params, body }) => {
  const o = own(db.labOrders, doctorOf(auth), params.id)
  live(auth, o)
  if (o.status !== 'draft') throw conflict('Only a draft order can be edited.', 'IMMUTABLE')
  const { tests, ...rest } = body
  Object.assign(o, rest)
  if (tests) o.tests = withIds(tests)
  return o
})

register('POST', '/doctor/lab-orders/:id/issue', ({ auth, params }) => {
  const o = own(db.labOrders, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, o)
  if (o.status !== 'draft') throw conflict('Only a draft can be issued.')
  if (o.tests.length === 0) throw invalid({ tests: 'Add at least one test.' })
  o.status = 'issued'
  o.issuedAt = now()
  audit(doctor.id, share, 'labOrderIssued', { refId: o.id, label: o.number })
  return o
})

register('POST', '/doctor/lab-orders/:id/complete', ({ auth, params, body }) => {
  const o = own(db.labOrders, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, o)
  if (o.status !== 'issued') throw conflict('Only an issued order can be completed.')
  // Results are copied from a report the patient really uploaded and shared; never typed in.
  const [doc] = permittedDocs(share, [body.documentId])
  const results = doc.fields
    .filter((f) => LAB_KEYS.includes(f.key) && f.state !== 'rejected' && f.value !== null)
    .map((f) => ({
      key: f.key,
      value: f.value,
      unit: f.unit,
      reference: f.reference,
      verified: verified(f),
      date: doc.date,
    }))
  if (doc.type !== 'bloodReport' || results.length === 0) {
    throw invalid({ documentId: 'This document has no lab results to attach.' })
  }
  Object.assign(o, {
    status: 'completed',
    completedAt: now(),
    resultDocumentId: doc.id,
    resultDocumentTitle: doc.title,
    results,
  })
  audit(doctor.id, share, 'labOrderCompleted', { refId: o.id, label: o.number })
  return o
})

register('POST', '/doctor/lab-orders/:id/cancel', ({ auth, params }) => {
  const o = own(db.labOrders, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, o)
  if (!['draft', 'issued'].includes(o.status)) throw conflict('This order is closed.')
  o.status = 'cancelled'
  o.cancelledAt = now()
  audit(doctor.id, share, 'labOrderCancelled', { refId: o.id, label: o.number })
  return o
})

// ---- follow-ups ------------------------------------------------------------------------------

register('GET', '/doctor/follow-ups', ({ auth, query }) =>
  scoped(db.followUps, doctorOf(auth), query)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((f) => ({ ...f, status: followStatus(f) })),
)

register('POST', '/doctor/shares/:shareId/follow-ups', ({ auth, params, body }) => {
  const ctx = access(auth, params.shareId)
  if (!body.dueDate || body.dueDate < today()) {
    throw invalid({ dueDate: 'Choose today or a later date.' })
  }
  if (!body.reason?.trim()) throw invalid({ reason: 'Say what the follow-up is for.' })
  const f = {
    id: rid('fu'),
    ...identity(ctx),
    consultationId: body.consultationId ?? null,
    dueDate: body.dueDate,
    reason: body.reason.trim(),
    status: 'scheduled',
    completedAt: null,
    createdAt: now(),
  }
  db.followUps.push(f)
  audit(ctx.doctor.id, ctx.share, 'followUpCreated', { refId: f.id, label: f.reason })
  return { ...f, status: followStatus(f) }
})

const closeFollowUp =
  (status) =>
  ({ auth, params }) => {
    const f = own(db.followUps, doctorOf(auth), params.id)
    const { doctor, share } = live(auth, f)
    if (f.status !== 'scheduled') throw conflict('This follow-up is already closed.')
    f.status = status
    if (status === 'completed') f.completedAt = now()
    audit(doctor.id, share, status === 'completed' ? 'followUpCompleted' : 'followUpCancelled', {
      refId: f.id,
      label: f.reason,
    })
    return { ...f, status: followStatus(f) }
  }
register('POST', '/doctor/follow-ups/:id/complete', closeFollowUp('completed'))
register('POST', '/doctor/follow-ups/:id/cancel', closeFollowUp('cancelled'))

// ---- clinical documents ----------------------------------------------------------------------

register('GET', '/doctor/clinical-documents', ({ auth, query }) =>
  scoped(db.clinicalDocs, doctorOf(auth), query).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  ),
)

register('POST', '/doctor/shares/:shareId/clinical-documents', ({ auth, params, body }) => {
  const ctx = access(auth, params.shareId)
  if (!body.title?.trim() || !body.body?.trim()) {
    throw invalid({ title: 'Enter a title and the document text.' })
  }
  const d = {
    id: rid('cdoc'),
    number: code('DOC'),
    ...identity(ctx),
    kind: body.kind,
    title: body.title.trim(),
    recipient: body.recipient ?? '',
    body: body.body.trim(),
    status: 'draft',
    finalisedAt: null,
    signedAt: null,
    createdAt: now(),
  }
  db.clinicalDocs.push(d)
  return d
})

register('PATCH', '/doctor/clinical-documents/:id', ({ auth, params, body }) => {
  const d = own(db.clinicalDocs, doctorOf(auth), params.id)
  live(auth, d)
  if (d.status !== 'draft') throw conflict('Only a draft can be edited.', 'IMMUTABLE')
  Object.assign(d, body)
  return d
})

const advanceDoc =
  (to) =>
  ({ auth, params }) => {
    const d = own(db.clinicalDocs, doctorOf(auth), params.id)
    const { doctor, share } = live(auth, d)
    const from = { finalised: 'draft', signed: 'finalised' }[to]
    if (d.status !== from) throw conflict(`Only a ${from} document can become ${to}.`)
    d.status = to
    if (to === 'finalised') d.finalisedAt = now()
    else d.signedAt = now()
    audit(doctor.id, share, 'documentGenerated', { refId: d.id, label: `${d.title} (${to})` })
    return d
  }
register('POST', '/doctor/clinical-documents/:id/finalise', advanceDoc('finalised'))
register('POST', '/doctor/clinical-documents/:id/sign', advanceDoc('signed'))
register('POST', '/doctor/clinical-documents/:id/cancel', ({ auth, params }) => {
  const d = own(db.clinicalDocs, doctorOf(auth), params.id)
  const { doctor, share } = live(auth, d)
  if (d.status === 'cancelled') throw conflict('Already cancelled.')
  d.status = 'cancelled'
  audit(doctor.id, share, 'documentGenerated', { refId: d.id, label: `${d.title} (cancelled)` })
  return d
})
