import { useCallback } from 'react'
import { nanoid } from '@reduxjs/toolkit'
import { useDispatch } from 'react-redux'
import { UPLOAD_LIMITS } from '@/lib/constants'
import {
  fileQueued,
  uploadAccepted,
  uploadProgressed,
  uploadStatusChanged,
} from './uploadQueueSlice'
import { useUploadDocumentMutation } from './documentsApi'

const validate = (file) => {
  if (!UPLOAD_LIMITS.acceptedMimeTypes.includes(file.type)) return 'documents:upload.errors.type'
  if (file.size > UPLOAD_LIMITS.maxBytes) return 'documents:upload.errors.size'
  return null
}

/**
 * Queues files for upload. Only plain metadata goes into Redux (never the File object).
 * Accepts real File objects or `{ name, size, type }` descriptors, which the sample buttons use.
 */
export function useUploader() {
  const dispatch = useDispatch()
  const [upload] = useUploadDocumentMutation()

  const run = useCallback(
    async (file) => {
      const id = nanoid()
      dispatch(fileQueued({ id, name: file.name, size: file.size, mimeType: file.type }))

      const problem = validate(file)
      if (problem) {
        dispatch(uploadStatusChanged({ id, status: 'failed', error: problem }))
        return
      }

      dispatch(uploadProgressed({ id, progress: 50 }))
      try {
        const body = new FormData()
        body.append('file', file)
        const { documentId } = await upload(body).unwrap()
        dispatch(uploadAccepted({ id, documentId }))
      } catch (err) {
        const error =
          {
            DUPLICATE: 'documents:upload.errors.duplicate',
            FILE_TOO_LARGE: 'documents:upload.errors.size',
            UNSUPPORTED_TYPE: 'documents:upload.errors.type',
          }[err?.data?.code] ?? 'documents:upload.errors.server'
        dispatch(uploadStatusChanged({ id, status: 'failed', error }))
      }
    },
    [dispatch, upload],
  )

  return useCallback((files) => Array.from(files).forEach(run), [run])
}
