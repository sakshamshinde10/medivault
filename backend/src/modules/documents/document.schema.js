import { z } from 'zod'
import { DOCUMENT_TYPES } from '../../ai/extraction/catalog.js'

export const listQuery = z.object({
  type: z.enum(DOCUMENT_TYPES).optional(),
  limit: z.coerce.number().int().min(1).max(300).optional(),
})
export const docParams = z.object({ documentId: z.string().min(1).max(40) })
export const fieldParams = docParams.extend({ fieldId: z.string().min(1).max(10) })

export const fieldAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('confirm') }),
  z.object({ action: z.literal('reject') }),
  z.object({ action: z.literal('reset') }),
  z.object({ action: z.literal('edit'), value: z.string().trim().min(1).max(300) }),
])
