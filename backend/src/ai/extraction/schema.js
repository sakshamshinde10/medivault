import { z } from 'zod'
import { DOCUMENT_TYPES } from './catalog.js'

const text = (max) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((v) => v ?? null)

/** Models sometimes return fields as { key: {...} } instead of a list. Accept both. */
const fieldList = z.preprocess(
  (value) =>
    value && !Array.isArray(value) && typeof value === 'object'
      ? Object.entries(value).map(([key, v]) => ({ key, ...(v ?? {}) }))
      : value,
  z
    .array(
      z.object({
        key: z.string().max(40),
        value: z
          .union([z.string(), z.number()])
          .nullish()
          .transform((v) => (v == null ? null : String(v).slice(0, 300))),
        unit: text(40),
        reference: text(60),
        confidence: z.number().catch(0),
        line: z.number().int().catch(-1),
      }),
    )
    .max(80),
)

/** What we accept from the model. It is validated here: the model is never trusted. */
export const modelOutputSchema = z.object({
  isMedicalDocument: z.boolean(),
  documentType: z.enum([...DOCUMENT_TYPES, 'other']),
  title: text(120),
  facility: text(160),
  documentDate: text(20),
  language: text(20),
  sourceLines: z.array(z.string().max(400)).max(300),
  fields: fieldList.default([]),
  warnings: z.array(z.string().max(200)).max(10).default([]),
})

/**
 * What we ask the model for. Hand-written and small: Gemini rejects schemas with many length
 * limits ("too many states"), so limits are enforced by the validation above instead.
 */
export const modelOutputJsonSchema = {
  type: 'object',
  properties: {
    isMedicalDocument: { type: 'boolean' },
    documentType: { type: 'string', enum: [...DOCUMENT_TYPES, 'other'] },
    title: { type: 'string', nullable: true },
    facility: { type: 'string', nullable: true },
    documentDate: { type: 'string', nullable: true },
    language: { type: 'string', nullable: true },
    sourceLines: { type: 'array', items: { type: 'string' } },
    fields: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string' },
          value: { type: 'string', nullable: true },
          unit: { type: 'string', nullable: true },
          reference: { type: 'string', nullable: true },
          confidence: { type: 'number' },
          line: { type: 'integer' },
        },
        required: ['key', 'value', 'confidence', 'line'],
      },
    },
    warnings: { type: 'array', items: { type: 'string' } },
  },
  required: ['isMedicalDocument', 'documentType', 'sourceLines', 'fields'],
}
