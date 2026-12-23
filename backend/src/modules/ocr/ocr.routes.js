import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { AppError } from '../../lib/errors.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { docParams } from '../documents/document.schema.js'
import { DOCUMENT_CLASSES, MEDICINE_KEYS } from './transcribe.js'

const value = z.string().max(300).nullable()
const rotation = z.coerce
  .number()
  .pipe(z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]))
// Reading a document sends it to external AI providers, so it needs the patient's explicit yes.
const consent = z.union([z.literal(true), z.literal('true')], {
  error: 'Consent to external processing is required.',
})
const uploadBody = z.object({ consent, rotation: rotation.default(0) })
const startBody = z.object({
  consent,
  rotation: rotation.optional(),
  documentClass: z.enum(DOCUMENT_CLASSES).optional(),
})
const regionBody = z.object({ medicineId: z.string().min(1).max(40) })
const reviewBody = z.object({
  header: z.strictObject({
    doctorName: value,
    facility: value,
    date: value,
    patientName: value,
    followUp: value,
  }),
  diagnosis: z.array(value).max(30).optional(),
  labTests: z.array(value).max(30).optional(),
  medicines: z
    .array(
      z.object({
        id: z.string().max(40).nullish(),
        remove: z.boolean().optional(),
        ...Object.fromEntries(MEDICINE_KEYS.map((k) => [k, value])),
      }),
    )
    .max(25),
})
const pageParams = docParams.extend({ page: z.coerce.number().int().min(1).max(50) })

export function ocrRoutes(config, ocr, limiter) {
  const router = Router()
  const guard = [requireAuth(config), requireRole('patient')]
  const receive = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes, files: 1, fields: 5, parts: 8 },
  }).single('file')
  const uploadOne = (req, res, next) =>
    receive(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(413, 'This file is too large.', 'FILE_TOO_LARGE'))
      }
      if (err) return next(new AppError(400, 'The upload could not be read.', 'BAD_UPLOAD'))
      if (!req.file) return next(new AppError(400, 'Choose a file to upload.', 'NO_FILE'))
      return next()
    })
  const unreadable = (run) =>
    asyncHandler(async (req, res) => {
      try {
        await run(req, res)
      } catch (err) {
        if (err.name === 'ProcessingError') {
          throw new AppError(422, 'This file could not be opened.', err.code)
        }
        throw err
      }
    })

  router.post(
    '/prescriptions/quality',
    guard,
    limiter,
    uploadOne,
    unreadable(async (req, res) => res.json(await ocr.checkQuality(req.file))),
  )
  router.post(
    '/prescriptions',
    guard,
    limiter,
    uploadOne,
    validate({ body: uploadBody }),
    asyncHandler(async (req, res) => {
      const doc = await ocr.upload(req.auth.id, req.file, { rotation: req.body.rotation })
      res.status(202).json({ documentId: doc._id })
    }),
  )
  router.post(
    '/:documentId/ocr',
    guard,
    limiter,
    validate({ params: docParams, body: startBody }),
    asyncHandler(async (req, res) => {
      await ocr.start(req.auth.id, req.params.documentId, req.body)
      res.status(202).json({ documentId: req.params.documentId })
    }),
  )
  router.get(
    '/:documentId/ocr',
    guard,
    validate({ params: docParams }),
    asyncHandler(async (req, res) =>
      res.json(await ocr.result(req.auth.id, req.params.documentId)),
    ),
  )
  router.delete(
    '/:documentId/ocr',
    guard,
    validate({ params: docParams }),
    asyncHandler(async (req, res) => {
      await ocr.cancel(req.auth.id, req.params.documentId)
      res.status(204).end()
    }),
  )
  router.post(
    '/:documentId/ocr/regions',
    guard,
    limiter,
    validate({ params: docParams, body: regionBody }),
    asyncHandler(async (req, res) => {
      await ocr.requestReread(req.auth.id, req.params.documentId, req.body.medicineId)
      res.status(202).json({ ok: true })
    }),
  )
  router.put(
    '/:documentId/ocr/review',
    guard,
    validate({ params: docParams, body: reviewBody }),
    asyncHandler(async (req, res) => {
      await ocr.review(req.auth.id, req.params.documentId, req.body)
      res.json(await ocr.result(req.auth.id, req.params.documentId))
    }),
  )
  // The upright page image the positions refer to.
  router.get(
    '/:documentId/pages/:page',
    guard,
    validate({ params: pageParams }),
    unreadable(async (req, res) => {
      const image = await ocr.page(req.auth.id, req.params.documentId, Number(req.params.page))
      res.set({ 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' })
      res.set('Cache-Control', 'private, no-store')
      res.end(image)
    }),
  )
  return router
}
