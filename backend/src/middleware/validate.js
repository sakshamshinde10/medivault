import { validationFailed } from '../lib/errors.js'

/**
 * validate({ body, query, params }) parses with Zod and replaces the request parts with the
 * parsed values, so handlers only ever see validated, trimmed, typed input.
 */
export const validate = (schemas) => (req, _res, next) => {
  const details = {}
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue
    const result = schemas[part].safeParse(req[part])
    if (result.success) {
      Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true })
    } else {
      for (const issue of result.error.issues) {
        details[[part, ...issue.path].join('.')] = issue.message
      }
    }
  }
  next(Object.keys(details).length ? validationFailed(details) : undefined)
}
