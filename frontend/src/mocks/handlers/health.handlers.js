import { db } from '@/mocks/fixtures'
import { recomputeStatus, settleDocument } from '@/mocks/fixtures/documents'
import { documentsOf as visibleDocuments, labSeries } from '@/mocks/fixtures/derive'
import { ApiError } from './ApiError'
import { register } from './router'

const patientId = (auth) => {
  const id = auth.user?.id
  if (!id) throw new ApiError(401, 'Sign in to continue.', 'UNAUTHENTICATED')
  return id
}

const allDocumentsOf = (id) => (db.documentsByPatient[id] ?? []).map((d) => settleDocument(d))
const documentsOf = (id) => visibleDocuments(id)
const conflictsOf = (id) => db.conflictsByPatient[id] ?? []

register('GET', '/patient/dashboard', ({ auth }) => {
  const id = patientId(auth)
  const documents = allDocumentsOf(id)
  const flags = db.flagsByPatient[id] ?? { gaps: [] }
  const sorted = [...documents].sort((a, b) => b.date.localeCompare(a.date))

  return {
    counts: {
      documents: documents.length,
      needsReview: documents.filter((d) => d.status === 'needsReview' || d.status === 'conflict')
        .length,
      conflicts: conflictsOf(id).filter((c) => c.status === 'open').length,
      gaps: flags.gaps.length,
    },
    recentDocuments: sorted.slice(0, 4),
    hemoglobin: db.hemoglobinByPatient[id] ?? null,
  }
})

// ---- Timeline -------------------------------------------------------------------------------

const HIGHLIGHT_KEYS = ['hemoglobin', 'wbc', 'platelets', 'medication', 'dose', 'diagnosis']

register('GET', '/patient/timeline', ({ auth }) => {
  const id = patientId(auth)
  const events = documentsOf(id)
    .filter((d) => d.status !== 'processing')
    .map((d) => ({
      id: d.id,
      documentId: d.id,
      date: d.date,
      type: d.type,
      title: d.title,
      facility: d.facility,
      status: d.status,
      highlights: d.fields
        .filter((f) => HIGHLIGHT_KEYS.includes(f.key) && f.value !== null && f.state !== 'rejected')
        .slice(0, 3)
        .map(({ key, value, unit }) => ({ key, value, unit })),
    }))
    .sort((a, b) => b.date.localeCompare(a.date))

  return {
    events,
    gaps: db.flagsByPatient[id]?.gaps ?? [],
    conflicts: conflictsOf(id),
  }
})

// ---- Conflicts ------------------------------------------------------------------------------

const syncConflictFlags = (id, conflict) => {
  const open = conflict.status === 'open'
  for (const side of conflict.sides) {
    const doc = (db.documentsByPatient[id] ?? []).find((d) => d.id === side.documentId)
    if (!doc) continue
    // Only the later document carries the "conflict" status.
    if (side === conflict.sides[conflict.sides.length - 1]) {
      doc.baseStatus = open ? 'conflict' : undefined
      recomputeStatus(doc)
    }
  }
}

register('PATCH', '/conflicts/:conflictId', ({ auth, params, body }) => {
  const id = patientId(auth)
  const conflict = conflictsOf(id).find((c) => c.id === params.conflictId)
  if (!conflict) throw new ApiError(404, 'Flag not found.', 'NOT_FOUND')

  const note = String(body.note ?? '').trim()
  if (body.action === 'resolve') {
    const valid = [...conflict.sides.map((s) => s.documentId), 'neither']
    if (!valid.includes(body.choice)) throw new ApiError(422, 'Choose an option.', 'VALIDATION')
    Object.assign(conflict, { status: 'resolved', choice: body.choice, note: note || null })
  } else if (body.action === 'dismiss') {
    if (!note) throw new ApiError(422, 'A note is required.', 'VALIDATION')
    Object.assign(conflict, { status: 'dismissed', choice: null, note })
  } else if (body.action === 'reopen') {
    Object.assign(conflict, { status: 'open', choice: null, note: null })
  } else {
    throw new ApiError(400, 'Unknown action.', 'BAD_REQUEST')
  }
  syncConflictFlags(id, conflict)
  return conflict
})

// ---- Lab trends -----------------------------------------------------------------------------

register('GET', '/patient/labs', ({ auth }) => labSeries(documentsOf(patientId(auth))))
