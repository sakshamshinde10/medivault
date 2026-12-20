import { createHash, randomBytes } from 'node:crypto'
import { EXTENSION, sniffMime } from '../../lib/fileSniff.js'
import { AppError, conflict, notFound } from '../../lib/errors.js'
import { ProcessingError } from '../../lib/processingError.js'
import { DATE_KEYS } from '../../ai/extraction/catalog.js'
import { parseLooseDate, plausibleDate } from '../../ai/extraction/dates.js'
import { normaliseExtraction } from '../../ai/extraction/normalise.js'
import { DocumentAudit, MedicalDocument, deriveStatus } from './document.model.js'

const MAX_DOCUMENTS = 300

export function createDocumentService({
  storage,
  extractor,
  queue,
  logger,
  onChange = async () => {},
}) {
  /** Reads the stored file, asks the model, saves the result. Never throws: it records failure. */
  async function process(documentId) {
    const doc = await MedicalDocument.findById(documentId)
    if (!doc || doc.status !== 'processing') return
    try {
      const buffer = await storage.read(doc.fileKey)
      const raw = await extractor.extract({ buffer, mimeType: doc.mimeType })
      const result = normaliseExtraction(raw, { uploadedAt: doc.createdAt })
      Object.assign(doc, {
        type: result.type,
        title: result.title,
        facility: result.facility,
        date: result.date,
        language: result.language,
        sourceText: result.sourceText,
        fields: result.fields,
        warnings: result.warnings,
        model: extractor.model ?? extractor.name,
        processedAt: new Date(),
        failureCode: null,
        status: 'needsReview',
      })
      doc.status = deriveStatus(doc)
    } catch (err) {
      const code = err instanceof ProcessingError ? err.code : 'AI_ERROR'
      if (!(err instanceof ProcessingError))
        logger?.error({ err: err.message }, 'processing crashed')
      logger?.warn({ documentId, code }, 'document processing failed')
      Object.assign(doc, { status: 'failed', failureCode: code })
    }
    await doc.save()
    try {
      await onChange(doc.patientId)
    } catch (err) {
      logger?.warn({ documentId, err: err.message }, 'post-processing sync failed')
    }
  }

  const enqueue = (documentId) => queue.add(() => process(documentId))

  async function upload(patientId, file) {
    const mimeType = sniffMime(file.buffer)
    if (!mimeType) {
      throw new AppError(415, 'Only PDF, JPG or PNG files are accepted.', 'UNSUPPORTED_TYPE')
    }
    if ((await MedicalDocument.countDocuments({ patientId, deletedAt: null })) >= MAX_DOCUMENTS) {
      throw new AppError(409, 'You have reached the document limit.', 'DOCUMENT_LIMIT')
    }
    const sha256 = createHash('sha256').update(file.buffer).digest('hex')
    const existing = await MedicalDocument.findOne({ patientId, sha256, deletedAt: null }).select('_id')
    if (existing) {
      throw new AppError(409, 'This file is already in your records.', 'DUPLICATE', {
        documentId: existing._id,
      })
    }

    const fileKey = `${patientId}/${randomBytes(12).toString('hex')}.${EXTENSION[mimeType]}`
    await storage.put(fileKey, file.buffer, mimeType)
    let doc
    try {
      doc = await MedicalDocument.create({
        patientId,
        fileKey,
        fileName: String(file.originalname ?? 'document').slice(-120),
        mimeType,
        size: file.buffer.length,
        sha256,
      })
    } catch (err) {
      // Avoid orphaned files in persistent storage when the database write fails.
      await storage.remove(fileKey).catch((cleanErr) => {
        logger?.warn({ fileKey, err: cleanErr.message }, 'orphan file cleanup failed')
      })
      if (err?.code === 11000) {
        const dup = await MedicalDocument.findOne({ patientId, sha256 }).select('_id')
        throw new AppError(409, 'This file is already in your records.', 'DUPLICATE', {
          ...(dup ? { documentId: dup._id } : {}),
        })
      }
      throw err
    }
    await DocumentAudit.create({
      patientId,
      documentId: doc._id,
      action: 'uploaded',
      title: doc.fileName,
      sha256,
    }).catch((err) => logger?.warn({ err: err.message }, 'document upload audit failed'))
    enqueue(doc._id)
    return doc
  }

  async function getOwned(patientId, documentId) {
    // The patient id and active flag are part of the query: deleted or other patients' docs are 404.
    const doc = await MedicalDocument.findOne({ _id: documentId, patientId, deletedAt: null })
    if (!doc) throw notFound('Document not found.')
    return doc
  }

  async function updateField(patientId, documentId, fieldId, body) {
    const doc = await getOwned(patientId, documentId)
    if (doc.status === 'processing' || doc.status === 'failed') {
      throw conflict('This document has not been read yet.', 'NOT_READY')
    }
    const field = doc.fields.find((f) => f.id === fieldId)
    if (!field) throw notFound('Field not found.')

    if (body.action === 'confirm') {
      if (field.value == null) throw conflict('There is no value to confirm.', 'NO_VALUE')
      field.state = 'confirmed'
    } else if (body.action === 'reject') field.state = 'rejected'
    else if (body.action === 'reset') {
      field.value = field.original
      field.state = 'extracted'
    } else {
      field.value = body.value
      field.state = 'edited'
      if (DATE_KEYS.includes(field.key)) {
        const parsed = parseLooseDate(body.value)
        if (plausibleDate(parsed)) doc.date = parsed
      }
    }
    doc.status = deriveStatus(doc)
    await doc.save()
    await onChange(patientId)
    return doc
  }

  /** Confirms every value that was found. Values that were not found stay as "not available". */
  async function confirmAll(patientId, documentId) {
    const doc = await getOwned(patientId, documentId)
    if (doc.status === 'processing' || doc.status === 'failed') {
      throw conflict('This document has not been read yet.', 'NOT_READY')
    }
    for (const f of doc.fields) {
      if (f.state === 'extracted' && f.value != null) f.state = 'confirmed'
    }
    doc.status = deriveStatus(doc)
    await doc.save()
    await onChange(patientId)
    return doc
  }

  async function retry(patientId, documentId) {
    const doc = await getOwned(patientId, documentId)
    if (doc.status !== 'failed')
      throw conflict('This document does not need another try.', 'NOT_FAILED')
    doc.status = 'processing'
    doc.failureCode = null
    await doc.save()
    enqueue(doc._id)
    return doc
  }

  async function remove(patientId, documentId) {
    const doc = await getOwned(patientId, documentId)
    const deletedAt = new Date()
    const originalSha256 = doc.originalSha256 ?? doc.sha256
    const fileKey = doc.fileKey
    // Soft-delete immediately hides the document everywhere while preserving audit history.
    // Suffix sha256 so the patient may re-upload the exact same file later without an index conflict.
    doc.deletedAt = deletedAt
    doc.deletedBy = patientId
    doc.originalSha256 = originalSha256
    doc.sha256 = `${originalSha256}:deleted:${deletedAt.getTime()}`
    await doc.save()
    await DocumentAudit.create({
      patientId,
      documentId: doc._id,
      action: 'deleted',
      title: doc.title ?? doc.fileName,
      sha256: originalSha256,
      at: deletedAt,
    }).catch((err) => logger?.warn({ err: err.message }, 'document delete audit failed'))
    try {
      await storage.remove(fileKey)
    } catch (err) {
      logger?.warn(
        { documentId: doc._id, fileKey, err: err.message },
        'orphan file could not be deleted from storage',
      )
    }
    await onChange(patientId)
  }

  /** After a restart nothing is running, so anything still "processing" was interrupted. */
  const recoverInterrupted = () =>
    MedicalDocument.updateMany(
      { status: 'processing', deletedAt: null },
      { status: 'failed', failureCode: 'INTERRUPTED' },
    )

  const stream = (doc) => storage.stream(doc.fileKey)

  return {
    upload,
    stream,
    getOwned,
    updateField,
    confirmAll,
    retry,
    remove,
    recoverInterrupted,
    process,
  }
}
