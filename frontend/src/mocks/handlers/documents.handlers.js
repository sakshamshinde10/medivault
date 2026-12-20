import { db } from '@/mocks/fixtures'
import { createUploadedDocument, recomputeStatus, settleDocument } from '@/mocks/fixtures/documents'
import { UPLOAD_LIMITS } from '@/lib/constants'
import { ApiError } from './ApiError'
import { register } from './router'

const mine = (auth) => {
  const id = auth.user?.id
  if (!id) throw new ApiError(401, 'Sign in to continue.', 'UNAUTHENTICATED')
  return (db.documentsByPatient[id] ??= [])
}

const find = (auth, documentId) => {
  const doc = mine(auth).find((d) => d.id === documentId)
  if (!doc) throw new ApiError(404, 'Document not found.', 'NOT_FOUND')
  return settleDocument(doc)
}

const summary = ({
  id,
  title,
  type,
  facility,
  date,
  status,
  fields,
  fileName,
  size,
  mimeType,
}) => ({
  id,
  title,
  type,
  facility,
  date,
  status,
  fieldCount: fields.length,
  reviewedCount: fields.filter((f) => f.state !== 'extracted').length,
  pendingCount: fields.filter((f) => f.state === 'extracted' && f.value !== null).length,
  fileName: fileName ?? null,
  size: size ?? null,
  mimeType: mimeType ?? null,
})

const publicDoc = ({ readyAt: _readyAt, baseStatus: _baseStatus, ...doc }) => doc

register('GET', '/documents', ({ auth, query }) => {
  const docs = mine(auth).map((d) => settleDocument(d))
  const filtered = query.type ? docs.filter((d) => d.type === query.type) : docs
  return [...filtered].sort((a, b) => b.date.localeCompare(a.date)).map(summary)
})

register('GET', '/documents/:documentId', ({ auth, params }) =>
  publicDoc(find(auth, params.documentId)),
)

register('POST', '/documents', ({ auth, body }) => {
  if (!UPLOAD_LIMITS.acceptedMimeTypes.includes(body.mimeType)) {
    throw new ApiError(415, 'Only PDF, JPG or PNG files are accepted.', 'UNSUPPORTED_TYPE')
  }
  if (body.size > UPLOAD_LIMITS.maxBytes) {
    throw new ApiError(413, 'This file is too large.', 'FILE_TOO_LARGE')
  }
  const doc = createUploadedDocument({
    id: `doc_${Date.now().toString(36)}`,
    name: body.name,
    size: body.size,
    mimeType: body.mimeType,
  })
  mine(auth).push(doc)
  return { documentId: doc.id }
})

const apply = {
  confirm: (f) => ({ ...f, state: 'confirmed' }),
  reject: (f) => ({ ...f, state: 'rejected' }),
  reset: (f) => ({ ...f, value: f.original, state: 'extracted' }),
}

register('PATCH', '/documents/:documentId/fields/:fieldId', ({ auth, params, body }) => {
  const doc = find(auth, params.documentId)
  const index = doc.fields.findIndex((f) => f.id === params.fieldId)
  if (index === -1) throw new ApiError(404, 'Field not found.', 'NOT_FOUND')

  if (body.action === 'edit') {
    const value = String(body.value ?? '').trim()
    if (!value) throw new ApiError(422, 'A value is required.', 'VALIDATION')
    doc.fields[index] = { ...doc.fields[index], value, state: 'edited' }
  } else if (apply[body.action]) {
    doc.fields[index] = apply[body.action](doc.fields[index])
  } else {
    throw new ApiError(400, 'Unknown action.', 'BAD_REQUEST')
  }
  recomputeStatus(doc)
  return publicDoc(doc)
})

// Confirms every value that was found. A value that was not found stays "not available".
register('POST', '/documents/:documentId/confirm', ({ auth, params }) => {
  const doc = find(auth, params.documentId)
  doc.fields = doc.fields.map((f) =>
    f.state === 'extracted' && f.value !== null ? { ...f, state: 'confirmed' } : f,
  )
  recomputeStatus(doc)
  return publicDoc(doc)
})
