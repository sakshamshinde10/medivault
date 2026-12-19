import { randomBytes } from 'node:crypto'

/** Readable, prefixed ids (usr_…, doc_…) matching what the frontend already expects. */
export const prefixedId = (prefix) => () => `${prefix}_${randomBytes(9).toString('base64url')}`

/** toJSON transform: expose `id`, hide Mongo internals. */
export const cleanJson = {
  transform(_doc, ret) {
    ret.id = ret._id
    delete ret._id
    delete ret.__v
    return ret
  },
}
