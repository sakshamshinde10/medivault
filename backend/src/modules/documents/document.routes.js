import { Router } from 'express'
import multer from 'multer'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { AppError } from '../../lib/errors.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import { validate } from '../../middleware/validate.js'
import { MedicalDocument, documentJson, documentSummary } from './document.model.js'
import { decryptFieldsInDoc } from '../../lib/crypto/fieldEncryption.js'
import { docParams, fieldAction, fieldParams, listQuery } from './document.schema.js'

export function documentRoutes(config, service) {
  const router = Router()
  router.use(requireAuth(config), requireRole('patient'))

  const receive = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes, files: 1, fields: 5, parts: 8 },
  }).single('file')

  const uploadOne = (req, res, next) =>
    receive(req, res, (err) => {
      if (!err) return next()
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(413, 'This file is too large.', 'FILE_TOO_LARGE'))
      }
      return next(new AppError(400, 'The upload could not be read.', 'BAD_UPLOAD'))
    })

  router.get(
    '/',
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      const filter = {
        patientId: req.auth.id,
        deletedAt: null,
        ...(req.query.type ? { type: req.query.type } : {}),
      }
      const limit = req.query.limit
      const query = MedicalDocument.find(filter).sort({ createdAt: -1, _id: -1 }).lean()
        .select('title type date facility status failureCode fileName mimeType size createdAt fields.state fields.value')
      if (limit) query.limit(limit + 1)
      // Only the facility is displayed here. Individual clinical values remain encrypted.
      const docs = (await query).map((doc) => decryptFieldsInDoc(doc, ['facility']))
      const pending = req.query.type ? [] : service.temporaryList(req.auth.id)
      const ordered = [...pending, ...docs].sort((a, b) => b.createdAt - a.createdAt)
      res.json((limit ? ordered.slice(0, limit + 1) : ordered).map(documentSummary))
    }),
  )

  router.post(
    '/',
    uploadOne,
    asyncHandler(async (req, res) => {
      if (!req.file) throw new AppError(400, 'Choose a file to upload.', 'NO_FILE')
      const doc = await service.upload(req.auth.id, req.file)
      res.status(202).json({ documentId: doc._id })
    }),
  )

  router.get(
    '/:documentId',
    validate({ params: docParams }),
    asyncHandler(async (req, res) => {
      const item = service.temporary(req.auth.id, req.params.documentId)
      res.json(documentJson(item ?? (await service.getOwned(req.auth.id, req.params.documentId))))
    }),
  )

  // The original file, exactly as uploaded.
  router.get(
    '/:documentId/file',
    validate({ params: docParams }),
    asyncHandler(async (req, res) => {
      const doc = await service.getOwned(req.auth.id, req.params.documentId)
      res.set({
        'Content-Type': doc.mimeType,
        'Content-Disposition': `inline; filename="document.${doc.mimeType.split('/')[1].replace('jpeg', 'jpg')}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      ;(await service.stream(doc)).pipe(res)
    }),
  )

  router.patch(
    '/:documentId/fields/:fieldId',
    validate({ params: fieldParams, body: fieldAction }),
    asyncHandler(async (req, res) => {
      const { documentId, fieldId } = req.params
      res.json(documentJson(await service.updateField(req.auth.id, documentId, fieldId, req.body)))
    }),
  )

  router.post(
    '/:documentId/confirm',
    validate({ params: docParams }),
    asyncHandler(async (req, res) => {
      res.json(documentJson(await service.confirmAll(req.auth.id, req.params.documentId)))
    }),
  )

  router.post(
    '/:documentId/retry',
    validate({ params: docParams }),
    asyncHandler(async (req, res) => {
      res.status(202).json(documentJson(await service.retry(req.auth.id, req.params.documentId)))
    }),
  )

  router.delete(
    '/:documentId',
    validate({ params: docParams }),
    asyncHandler(async (req, res) => {
      await service.remove(req.auth.id, req.params.documentId)
      res.status(204).end()
    }),
  )

  return router
}
