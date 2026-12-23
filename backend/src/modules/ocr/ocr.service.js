import { createHash, randomBytes } from 'node:crypto'
import { DATE_KEYS } from '../../ai/extraction/catalog.js'
import { parseLooseDate, plausibleDate } from '../../ai/extraction/dates.js'
import { normaliseExtraction } from '../../ai/extraction/normalise.js'
import { AppError, conflict, notFound } from '../../lib/errors.js'
import { EXTENSION, sniffMime } from '../../lib/fileSniff.js'
import { prefixedId } from '../../lib/ids.js'
import { ProcessingError } from '../../lib/processingError.js'
import { decryptString } from '../../lib/crypto/envelope.js'
import { DocumentAudit, MedicalDocument, deriveStatus } from '../documents/document.model.js'
import { OcrJob } from './ocr.model.js'
import { cropRegion, enhance, loadPages } from './pages.js'
import { assessQuality } from './quality.js'
import { mergeRegion, needsAnotherLook, reconcile } from './reconcile.js'
import { isPrescriptionClass, MEDICINE_KEYS, transcribe } from './transcribe.js'
import { createOcrWorker } from './worker.js'

const documentId = prefixedId('doc')
const FIELD_KEY = {
  name: 'medication',
  strength: 'dose',
  dosage: 'dosage',
  frequency: 'frequency',
  duration: 'duration',
  instructions: 'instructions',
}

export function createOcrService({
  storage,
  extractor,
  vision,
  dictionary,
  settings,
  logger,
  onChange = async () => {},
}) {
  const owned = async (patientId, id) => {
    const doc = await MedicalDocument.findOne({ _id: id, patientId, deletedAt: null })
    if (!doc) throw notFound('Document not found.')
    return doc
  }
  // ocrData is one encrypted JSON string; the model plugin has already decrypted it on load.
  const readData = (doc) => (doc.ocrData ? JSON.parse(decryptString(doc.ocrData)) : null)

  async function setStage(job, stage) {
    const res = await OcrJob.updateOne({ _id: job._id, active: true }, { $set: { stage } })
    if (!res.matchedCount) throw new ProcessingError('CANCELLED')
  }

  /** Reloads before writing so a delete or cancel during processing is respected. */
  async function saveTo(job, apply) {
    await setStage(job, 'saving')
    const doc = await MedicalDocument.findOne({ _id: job.documentId, deletedAt: null })
    if (!doc) return
    apply(doc)
    await doc.save()
    await onChange(doc.patientId).catch(() => logger?.warn('post-ocr sync failed'))
  }

  const rotate = (doc) => ({ rotation: doc.rotation ?? 0, maxPages: settings.maxPages })

  async function ocrPages(images, calls) {
    if (!vision.available) return { ocr: null, info: { ok: false, reason: vision.reason } }
    try {
      const pages = await Promise.all(
        images.map(async (img) => {
          calls.vision++
          return vision.recognize(await enhance(img))
        }),
      )
      return { ocr: { name: vision.name, pages }, info: { ok: true } }
    } catch (err) {
      const reason = err.reason ?? 'error'
      logger?.warn({ provider: vision.name, reason }, 'independent ocr unavailable')
      return { ocr: null, info: { ok: false, reason } }
    }
  }

  async function reread(medicine, images, ocrName, calls) {
    const page = images[medicine.page - 1]
    const crop = page && medicine.box && (await cropRegion(page, medicine.box))
    if (!crop) return medicine
    const [second, seen] = await Promise.all([
      (calls.gemini++, transcribe(extractor, [crop], { region: true }).catch(() => null)),
      ocrName && vision.available
        ? (calls.vision++, vision.recognize(crop).catch(() => null))
        : null,
    ])
    return mergeRegion(medicine, {
      transcription: second,
      ocr: seen && { name: ocrName, lines: seen.lines },
    })
  }

  const withDictionary = (medicines) =>
    medicines.map((m) => ({
      ...m,
      dictionary: dictionary.lookup(
        m.fields.name.value ?? m.fields.name.candidates[0]?.value,
        m.fields.strength.value,
      ),
    }))

  async function scan(job) {
    const doc = await MedicalDocument.findOne({ _id: job.documentId, deletedAt: null })
    if (!doc) return
    const started = Date.now()
    await setStage(job, 'preparing')
    let buffer
    try {
      buffer = await storage.read(doc.fileKey)
    } catch {
      throw new ProcessingError('STORAGE_ERROR')
    }
    const { pages, digitalText } = await loadPages(buffer, doc.mimeType, rotate(doc))
    const quality = digitalText
      ? []
      : await Promise.all(
          pages.map((p, i) =>
            assessQuality(i === 0 && doc.mimeType !== 'application/pdf' ? buffer : p, {
              mimeType: doc.mimeType,
              bytes: buffer.length,
            }),
          ),
        )

    await setStage(job, 'reading')
    const calls = { gemini: 1, vision: 0 }
    // The two readers run together and never see each other's output.
    const [transcription, independent] = await Promise.all([
      transcribe(extractor, pages),
      digitalText
        ? {
            ocr: {
              name: 'pdf-text',
              pages: digitalText.map((t) => ({
                lines: t
                  .split('\n')
                  .filter((l) => l.trim())
                  .map((text) => ({ text, box: null, confidence: null })),
              })),
            },
            info: { ok: false, reason: 'digitalText' },
          }
        : ocrPages(pages, calls),
    ])

    const documentClass = doc.classOverride ?? transcription.documentClass
    if (documentClass === 'notMedical') throw new ProcessingError('NOT_MEDICAL')

    if (!isPrescriptionClass(documentClass)) {
      // Reports and other records keep the existing extraction pipeline.
      const raw = await extractor.extract({ buffer, mimeType: doc.mimeType })
      const result = normaliseExtraction(raw, { uploadedAt: doc.createdAt })
      await saveTo(job, (d) => {
        Object.assign(d, result, {
          documentClass,
          pipeline: 'standard',
          ocrData: null,
          failureCode: null,
          processedAt: new Date(),
          status: 'needsReview',
        })
        d.status = deriveStatus(d)
      })
      return
    }

    await setStage(job, 'comparing')
    const result = reconcile({ ...transcription, documentClass }, independent.ocr)

    let passes = 0
    const uncertain = result.medicines.filter((m) => needsAnotherLook(m) && m.box)
    if (uncertain.length && settings.maxRegionPasses > 0) {
      await setStage(job, 'rereading')
      for (const medicine of uncertain.slice(0, settings.maxRegionPasses)) {
        const merged = await reread(medicine, pages, independent.ocr?.name, calls)
        result.medicines[result.medicines.indexOf(medicine)] = merged
        passes++
      }
    }

    const data = {
      ...result,
      classificationSource: doc.classOverride ? 'patient' : 'ai',
      medicines: withDictionary(result.medicines),
      dictionary: { available: dictionary.available, source: dictionary.source },
      providers: {
        gemini: { ok: true, model: extractor.model ?? extractor.name },
        ocr: { name: independent.ocr?.name ?? vision.name, ...independent.info },
      },
      transcript: (independent.ocr?.pages ?? []).map((p, i) => ({
        page: i + 1,
        lines: p.lines.map((l) => l.text),
      })),
      pageCount: pages.length,
      quality,
      stats: { regionPasses: passes, apiCalls: calls, durationMs: Date.now() - started },
      reviewedAt: null,
    }

    const header = data.header
    const trusted = (f) => (['agree', 'single'].includes(f.status) ? f.value : null)
    const date = parseLooseDate(trusted(header.date) ?? '')
    await saveTo(job, (d) => {
      Object.assign(d, {
        pipeline: 'ocr',
        documentClass,
        type: 'prescription',
        title: 'Prescription',
        facility: trusted(header.facility),
        date: plausibleDate(date) ? date : d.date,
        // Nothing enters the medical record until the patient has reviewed it.
        fields: [],
        sourceText: [],
        sourcePages: [],
        warnings: ['MEDICAL_REVIEW_REQUIRED'],
        medicalRelevance: 'medical',
        medicalReviewRequired: true,
        model: extractor.model ?? extractor.name,
        processedAt: new Date(),
        failureCode: null,
        status: 'needsReview',
        ocrData: JSON.stringify(data),
      })
    })
  }

  async function rereadOne(job) {
    const doc = await MedicalDocument.findOne({ _id: job.documentId, deletedAt: null })
    const data = doc && readData(doc)
    const index = data?.medicines.findIndex((m) => m.id === job.medicineId) ?? -1
    if (index < 0) return
    await setStage(job, 'rereading')
    const { pages } = await loadPages(await storage.read(doc.fileKey), doc.mimeType, rotate(doc))
    const calls = { gemini: 0, vision: 0 }
    const ocrName = data.providers.ocr.ok ? data.providers.ocr.name : null
    const merged = await reread(data.medicines[index], pages, ocrName, calls)
    await saveTo(job, (d) => {
      const latest = readData(d)
      latest.medicines[index] = withDictionary([merged])[0]
      latest.stats.regionPasses++
      latest.stats.apiCalls.gemini += calls.gemini
      latest.stats.apiCalls.vision += calls.vision
      d.ocrData = JSON.stringify(latest)
    })
  }

  const worker = createOcrWorker({
    run: (job) => (job.kind === 'regions' ? rereadOne(job) : scan(job)),
    onFailed: async (job, code) => {
      // A failed second look leaves the first result in place.
      if (job.kind !== 'scan' || code === 'CANCELLED') return
      await MedicalDocument.updateOne(
        { _id: job.documentId, deletedAt: null },
        { status: 'failed', failureCode: code },
      )
    },
    logger,
    concurrency: settings.concurrency,
    maxAttempts: settings.maxAttempts,
    timeoutMs: settings.timeoutMs,
    backoffMs: settings.backoffMs,
  })

  async function enqueue(doc, extra = {}) {
    try {
      await OcrJob.create({ documentId: doc._id, patientId: doc.patientId, ...extra })
    } catch (err) {
      if (err.code !== 11000) throw err // already queued or running
    }
    void worker.kick()
  }

  /** New prescription upload: stored (encrypted) first, so the work survives a restart. */
  async function upload(patientId, file, { rotation = 0 } = {}) {
    const mimeType = sniffMime(file.buffer)
    if (!mimeType) {
      throw new AppError(415, 'Only PDF, JPG, PNG or WEBP files are accepted.', 'UNSUPPORTED_TYPE')
    }
    const sha256 = createHash('sha256').update(file.buffer).digest('hex')
    const existing = await MedicalDocument.findOne({ patientId, sha256, deletedAt: null })
    if (existing) {
      // Sending the same scan again returns the same document instead of starting another job.
      if (existing.pipeline === 'ocr') return existing
      throw new AppError(409, 'This file is already in your records.', 'DUPLICATE', {
        documentId: existing._id,
      })
    }
    if ((await MedicalDocument.countDocuments({ patientId, deletedAt: null })) >= 300) {
      throw new AppError(409, 'You have reached the document limit.', 'DOCUMENT_LIMIT')
    }
    if ((await OcrJob.countDocuments({ patientId, active: true })) >= 4) {
      throw new AppError(429, 'Please wait for your other scans to finish.', 'UPLOAD_BUSY')
    }
    const id = documentId()
    const fileKey = `${patientId}/${randomBytes(12).toString('hex')}.${EXTENSION[mimeType]}`
    await storage.put(fileKey, file.buffer, mimeType)
    let doc
    try {
      doc = await MedicalDocument.create({
        _id: id,
        patientId,
        fileKey,
        fileName: String(file.originalname ?? 'prescription').slice(-120),
        mimeType,
        size: file.buffer.length,
        sha256,
        pipeline: 'ocr',
        rotation,
        type: 'prescription',
        status: 'processing',
      })
    } catch (err) {
      await storage.remove(fileKey).catch(() => {})
      if (err.code === 11000) return upload(patientId, file, { rotation })
      throw err
    }
    await DocumentAudit.create({
      patientId,
      documentId: id,
      action: 'uploaded',
      title: doc.fileName,
      sha256,
    }).catch(() => logger?.warn('document upload audit failed'))
    await enqueue(doc)
    return doc
  }

  /** Runs (or re-runs) the prescription scan on a document already in the patient's records. */
  async function start(patientId, id, { documentClass, rotation } = {}) {
    const doc = await owned(patientId, id)
    if (await OcrJob.exists({ documentId: id, active: true })) return doc
    if (doc.pipeline !== 'ocr' && doc.status === 'confirmed') {
      throw conflict('You have already confirmed this document.', 'ALREADY_CONFIRMED')
    }
    if (documentClass) doc.classOverride = documentClass
    if (rotation !== undefined) doc.rotation = rotation
    doc.pipeline = 'ocr'
    doc.status = 'processing'
    doc.failureCode = null
    await doc.save()
    await enqueue(doc)
    return doc
  }

  async function requestReread(patientId, id, medicineId) {
    const doc = await owned(patientId, id)
    const medicine = readData(doc)?.medicines.find((m) => m.id === medicineId)
    if (!medicine) throw notFound('Medicine line not found.')
    if (!medicine.box) throw conflict('This line has no position on the page.', 'NO_REGION')
    if (doc.status === 'processing') throw conflict('Still processing.', 'NOT_READY')
    const done = await OcrJob.countDocuments({ documentId: id, kind: 'regions', medicineId })
    if (done >= settings.maxAttempts) {
      throw new AppError(429, 'This line has been re-read enough times.', 'REREAD_LIMIT')
    }
    await enqueue(doc, { kind: 'regions', medicineId })
  }

  async function cancel(patientId, id) {
    const doc = await owned(patientId, id)
    const job = await OcrJob.findOneAndUpdate(
      { documentId: id, active: true },
      { $set: { active: false, status: 'cancelled' } },
    )
    if (job?.kind === 'scan') {
      doc.status = 'failed'
      doc.failureCode = 'CANCELLED'
      await doc.save()
    }
  }

  async function result(patientId, id) {
    const doc = await owned(patientId, id)
    const job = await OcrJob.findOne({ documentId: id }).sort({ createdAt: -1 })
    return {
      documentId: doc._id,
      status: doc.status,
      failureCode: doc.failureCode,
      documentClass: doc.documentClass ?? null,
      job: job && {
        kind: job.kind,
        status: job.status,
        stage: job.stage,
        medicineId: job.medicineId,
        attempts: job.attempts,
        errorCode: job.errorCode,
      },
      result: readData(doc),
    }
  }

  async function page(patientId, id, number) {
    const doc = await owned(patientId, id)
    const { pages } = await loadPages(await storage.read(doc.fileKey), doc.mimeType, rotate(doc))
    if (!pages[number - 1]) throw notFound('Page not found.')
    return pages[number - 1]
  }

  /**
   * The patient's check of the transcription. This is not clinical verification. Only values the
   * patient supplied or accepted become part of the record; anything left empty stays unresolved.
   */
  async function review(patientId, id, body) {
    const doc = await owned(patientId, id)
    const data = readData(doc)
    if (!data) throw conflict('There is nothing to review yet.', 'NOT_READY')
    if (await OcrJob.exists({ documentId: id, active: true })) {
      throw conflict('Still processing.', 'NOT_READY')
    }
    const stamp = { status: 'reviewed', reviewerId: patientId, reviewerRole: 'patient' }
    const reviewedAt = new Date().toISOString()
    const apply = (field, value) => {
      const next = value?.trim() || null
      field.review = {
        ...stamp,
        reviewedAt,
        value: next,
        outcome: !next ? 'unresolved' : next === field.value ? 'accepted' : 'corrected',
      }
    }
    const manual = (value = null) => ({ value, status: 'absent', candidates: [], flags: [] })

    for (const [key, value] of Object.entries(body.header)) apply(data.header[key], value)
    const listOf = (name, values) => {
      if (!values) return
      values.forEach((v, i) => apply((data[name][i] ??= manual()), v))
      data[name].length = values.length
    }
    listOf('diagnosis', body.diagnosis)
    listOf('labTests', body.labTests)

    const known = new Map(data.medicines.map((m) => [m.id, m]))
    data.medicines = body.medicines.map((input, i) => {
      const medicine = known.get(input.id) ?? {
        id: `med_added_${i + 1}`,
        rawLine: '',
        page: 1,
        box: null,
        addedByPatient: true,
        fields: Object.fromEntries(MEDICINE_KEYS.map((k) => [k, manual()])),
      }
      for (const key of MEDICINE_KEYS) apply(medicine.fields[key], input[key])
      medicine.removed = input.remove === true
      return medicine
    })
    data.reviewedAt = reviewedAt

    const lines = []
    const fields = []
    const push = (key, field, line = -1) => {
      const r = field.review
      if (!r?.value) return
      fields.push({
        id: `f${fields.length + 1}`,
        key,
        value: r.value,
        original: field.value,
        confidence: 1,
        line,
        state: r.outcome === 'accepted' ? 'confirmed' : 'edited',
      })
    }
    const { header } = data
    push('prescriber', header.doctorName)
    push('prescriptionDate', header.date)
    for (const d of data.diagnosis) push('diagnosis', d)
    for (const m of data.medicines) {
      if (m.removed) continue
      const name = m.fields.name.review.value
      if (!name) {
        // Never create a medicine from a name nobody could read.
        lines.push('A medicine line on this prescription could not be read reliably.')
        continue
      }
      const unreadable = MEDICINE_KEYS.slice(1).filter(
        (k) => !m.fields[k].review.value && m.fields[k].status !== 'absent',
      )
      const parts = MEDICINE_KEYS.slice(1)
        .map((k) => m.fields[k].review.value)
        .filter(Boolean)
      const note = unreadable.length
        ? ` (could not be reliably read: ${unreadable.join(', ')})`
        : ''
      const line = lines.push(`${[name, ...parts].join(', ')}${note}`) - 1
      for (const key of MEDICINE_KEYS) push(FIELD_KEY[key], m.fields[key], line)
    }
    for (const test of data.labTests) {
      if (test.review?.value) lines.push(`Recommended test: ${test.review.value}`)
    }
    push('followUp', header.followUp)

    const date = parseLooseDate(header.date.review?.value ?? '')
    if (plausibleDate(date)) {
      doc.date = date
      for (const f of fields) if (DATE_KEYS.includes(f.key)) f.line = -1
    }
    doc.facility = header.facility.review?.value ?? null
    doc.fields = fields
    doc.sourceText = lines
    doc.sourcePages = []
    doc.medicalReviewRequired = false
    doc.warnings = []
    doc.ocrData = JSON.stringify(data)
    doc.status = deriveStatus(doc)
    await doc.save()
    await onChange(patientId) // conflicts, timeline and the search index follow the review
    return doc
  }

  return {
    upload,
    start,
    requestReread,
    cancel,
    result,
    page,
    review,
    checkQuality: async (file) => {
      const mimeType = sniffMime(file.buffer)
      if (!mimeType) throw new AppError(415, 'Unsupported file.', 'UNSUPPORTED_TYPE')
      const { pages, digitalText } = await loadPages(file.buffer, mimeType, {
        maxPages: settings.maxPages,
      })
      if (digitalText) return { digital: true, pages: [] }
      const source = mimeType === 'application/pdf' ? pages : [file.buffer]
      return {
        digital: false,
        pages: await Promise.all(
          source.map((p) => assessQuality(p, { mimeType, bytes: file.buffer.length })),
        ),
      }
    },
    worker,
  }
}
