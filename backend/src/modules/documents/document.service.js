import { createHash, randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { EXTENSION, sniffMime } from '../../lib/fileSniff.js'
import { AppError, conflict, notFound } from '../../lib/errors.js'
import { prefixedId } from '../../lib/ids.js'
import { ProcessingError } from '../../lib/processingError.js'
import { DATE_KEYS } from '../../ai/extraction/catalog.js'
import { parseLooseDate, plausibleDate } from '../../ai/extraction/dates.js'
import { normaliseExtraction } from '../../ai/extraction/normalise.js'
import { DocumentAudit, MedicalDocument, deriveStatus } from './document.model.js'

const MAX_DOCUMENTS = 300
const STAGING_BYTES = 64 * 1024 * 1024
const STATUS_TTL = 15 * 60_000
const uploadId = prefixedId('doc')
const failureCode = (err) => (err instanceof ProcessingError ? err.code : 'AI_ERROR')

function extractedFields(result, extractor) {
  return {
    ...result,
    model: extractor.model ?? extractor.name,
    processedAt: new Date(),
    failureCode: null,
    status: 'needsReview',
  }
}

export function createDocumentService({
  storage,
  extractor,
  queue,
  logger,
  onChange = async () => {},
  rescan = null,
}) {
  const staging = new Map()
  let stagedBytes = 0

  function temporary(patientId, id) {
    const item = staging.get(id)
    return item?.patientId === patientId ? item : null
  }

  const temporaryList = (patientId) =>
    [...staging.values()].filter((item) => item.patientId === patientId)

  function forget(id) {
    const item = staging.get(id)
    if (!item) return
    clearTimeout(item.timer)
    staging.delete(id)
  }

  async function sync(patientId) {
    try {
      await onChange(patientId)
    } catch {
      logger?.warn('document post-processing sync failed')
    }
  }

  /** Reads the stored file, asks the model, saves the result. Never throws: it records failure. */
  async function process(documentId) {
    const doc = await MedicalDocument.findById(documentId)
    if (!doc || doc.status !== 'processing') return
    try {
      const buffer = await storage.read(doc.fileKey)
      const raw = await extractor.extract({ buffer, mimeType: doc.mimeType })
      const result = normaliseExtraction(raw, { uploadedAt: doc.createdAt })
      Object.assign(doc, extractedFields(result, extractor))
      doc.status = deriveStatus(doc)
    } catch (err) {
      const code = failureCode(err)
      logger?.warn({ documentId, code }, 'legacy document processing failed')
      Object.assign(doc, { status: 'failed', failureCode: code })
    }
    await doc.save()
    await sync(doc.patientId)
  }

  const enqueue = (documentId) => queue.add(() => process(documentId))

  async function upload(patientId, file) {
    const mimeType = sniffMime(file.buffer)
    if (!mimeType) {
      throw new AppError(415, 'Only PDF, JPG, PNG or WEBP files are accepted.', 'UNSUPPORTED_TYPE')
    }
    if ((await MedicalDocument.countDocuments({ patientId, deletedAt: null })) >= MAX_DOCUMENTS) {
      throw new AppError(409, 'You have reached the document limit.', 'DOCUMENT_LIMIT')
    }
    const sha256 = createHash('sha256').update(file.buffer).digest('hex')
    const existing = await MedicalDocument.findOne({ patientId, sha256, deletedAt: null }).select(
      '_id',
    )
    if (existing) {
      throw new AppError(409, 'This file is already in your records.', 'DUPLICATE', {
        documentId: existing._id,
      })
    }

    const pending = temporaryList(patientId).filter((item) => item.status === 'processing')
    const duplicate = pending.find((item) => item.sha256 === sha256)
    if (duplicate)
      throw new AppError(409, 'This file is already being checked.', 'DUPLICATE', {
        documentId: duplicate._id,
      })
    if (
      pending.length >= 4 ||
      staging.size >= 1000 ||
      stagedBytes + file.buffer.length > STAGING_BYTES
    ) {
      throw new AppError(
        429,
        'Document processing is busy. Please try again shortly.',
        'UPLOAD_BUSY',
      )
    }
    const item = {
      _id: uploadId(),
      patientId,
      mimeType,
      size: file.buffer.length,
      sha256,
      fileName: String(file.originalname ?? 'document').slice(-120),
      status: 'processing',
      processingStage: 'checking',
      temporary: true,
      createdAt: new Date(),
      fields: [],
      warnings: [],
    }
    const buffer = file.buffer
    stagedBytes += buffer.length
    staging.set(item._id, item)
    queue.add(async () => {
      let fileKey
      let persisted = false
      try {
        const raw = await extractor.extract({ buffer, mimeType })
        const result = normaliseExtraction(raw, { uploadedAt: item.createdAt })
        item.processingStage = 'preparing'
        fileKey = `${patientId}/${randomBytes(12).toString('hex')}.${EXTENSION[mimeType]}`
        await storage.put(fileKey, buffer, mimeType)
        const doc = new MedicalDocument({
          _id: item._id,
          patientId,
          fileKey,
          fileName: item.fileName,
          mimeType,
          size: item.size,
          sha256,
          ...extractedFields(result, extractor),
        })
        doc.status = deriveStatus(doc)
        await doc.save()
        persisted = true
        forget(item._id)
        await DocumentAudit.create({
          patientId,
          documentId: doc._id,
          action: 'uploaded',
          title: doc.fileName,
          sha256,
        }).catch(() => logger?.warn('document upload audit failed'))
        await sync(patientId)
      } catch (err) {
        if (fileKey && !persisted)
          await storage
            .remove(fileKey)
            .catch(() => logger?.warn('upload rollback storage cleanup failed'))
        const code = err?.code === 11000 ? 'DUPLICATE' : failureCode(err)
        logger?.warn({ documentId: item._id, code }, 'document intake did not complete')
        // Keep only short-lived generic status. The original, filename and extracted data are discarded.
        Object.assign(item, {
          status: 'failed',
          failureCode: code,
          fileName: null,
          sha256: null,
          size: 0,
        })
        item.timer = setTimeout(() => forget(item._id), STATUS_TTL)
        item.timer.unref()
      } finally {
        stagedBytes -= buffer.length
        buffer.fill(0)
      }
    })
    return item
  }

  async function getOwned(patientId, documentId) {
    // The patient id and active flag are part of the query: deleted or other patients' docs are 404.
    const doc = await MedicalDocument.findOne({ _id: documentId, patientId, deletedAt: null })
    if (!doc) throw notFound('Document not found.')
    return doc
  }

  async function updateField(patientId, documentId, fieldId, body) {
    if (temporary(patientId, documentId))
      throw conflict('This document is not available for review.', 'NOT_READY')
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
    if (temporary(patientId, documentId))
      throw conflict('This document is not available for review.', 'NOT_READY')
    const doc = await getOwned(patientId, documentId)
    if (doc.status === 'processing' || doc.status === 'failed') {
      throw conflict('This document has not been read yet.', 'NOT_READY')
    }
    doc.medicalReviewRequired = false
    for (const f of doc.fields) {
      if (f.state === 'extracted' && f.value != null) f.state = 'confirmed'
    }
    doc.status = deriveStatus(doc)
    await doc.save()
    await onChange(patientId)
    return doc
  }

  async function retry(patientId, documentId) {
    if (temporary(patientId, documentId))
      throw conflict('Please upload the file again.', 'UPLOAD_AGAIN')
    const doc = await getOwned(patientId, documentId)
    if (doc.status !== 'failed')
      throw conflict('This document does not need another try.', 'NOT_FAILED')
    if (doc.pipeline === 'ocr') return rescan(patientId, documentId)
    doc.status = 'processing'
    doc.failureCode = null
    await doc.save()
    enqueue(doc._id)
    return doc
  }

  async function remove(patientId, documentId) {
    const item = temporary(patientId, documentId)
    if (item) {
      if (item.status === 'processing')
        throw conflict('Wait for the document check to finish.', 'NOT_READY')
      forget(documentId)
      return
    }
    const doc = await getOwned(patientId, documentId)
    const deletedAt = new Date()
    const originalSha256 = doc.originalSha256 ?? doc.sha256
    const fileKey = doc.fileKey
    // Soft-delete immediately hides the document everywhere while preserving audit history.
    // Suffix sha256 so the patient may re-upload the exact same file later without an index conflict.
    doc.deletedAt = deletedAt
    doc.deletedBy = patientId
    doc.originalSha256 = originalSha256
    doc.ocrData = null // transcriptions are not needed for the audit trail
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
      // OCR jobs are stored in the database and resume by themselves.
      { status: 'processing', deletedAt: null, pipeline: mongoose.trusted({ $ne: 'ocr' }) },
      { status: 'failed', failureCode: 'INTERRUPTED' },
    )

  const stream = (doc) => storage.stream(doc.fileKey)

  return {
    upload,
    temporary,
    temporaryList,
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
