import { decryptString, encryptString } from './envelope.js'

/**
 * Mongoose plugin that transparently encrypts listed string / string[] / nested-array fields
 * with AES-256-GCM before saving to MongoDB, and decrypts them back into JS strings after
 * reading from MongoDB. Raw database inspection (`collection.findOne`) sees only `__enc1:...`.
 */
function transformPath(doc, spec, fn) {
  if (spec.includes('[]')) {
    const [arrKey, subKey] = spec.split('[]')
    const arr = doc[arrKey]
    if (!Array.isArray(arr)) return
    if (!subKey) {
      doc[arrKey] = arr.map((v) => (typeof v === 'string' ? fn(v) : v))
    } else {
      const field = subKey.replace(/^\./, '')
      for (const item of arr) {
        if (item && typeof item[field] === 'string') {
          item[field] = fn(item[field])
        }
      }
    }
    if (typeof doc.markModified === 'function') doc.markModified(arrKey)
    return
  }
  if (typeof doc[spec] === 'string') {
    doc[spec] = fn(doc[spec])
  }
}

export function encryptFieldsInDoc(doc, fields) {
  if (!doc) return doc
  for (const f of fields) transformPath(doc, f, encryptString)
  return doc
}

export function decryptFieldsInDoc(doc, fields) {
  if (!doc) return doc
  for (const f of fields) transformPath(doc, f, decryptString)
  return doc
}

/**
 * Attaches Mongoose hooks for automatic envelope encryption at rest:
 *  - Encrypts right before `save` (leaving the DB completely opaque)
 *  - Decrypts immediately after `save` and `init` (so application services stay clean)
 */
export function fieldEncryptionPlugin(schema, { fields = [] } = {}) {
  if (!fields.length) return

  schema.pre('save', function encryptOnSave() {
    encryptFieldsInDoc(this, fields)
  })

  schema.post('save', function decryptAfterSave(doc) {
    if (doc) decryptFieldsInDoc(doc, fields)
  })

  schema.post('init', function decryptAfterInit(doc) {
    if (doc) decryptFieldsInDoc(doc, fields)
  })
}
