/** An error the client may see. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(status, message, code = 'ERROR', details) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export const badRequest = (message, code = 'BAD_REQUEST', details) =>
  new AppError(400, message, code, details)
export const unauthorized = (message = 'Sign in to continue.', code = 'UNAUTHENTICATED') =>
  new AppError(401, message, code)
export const forbidden = (message = 'You cannot do that.', code = 'FORBIDDEN') =>
  new AppError(403, message, code)
export const notFound = (message = 'Not found.', code = 'NOT_FOUND') =>
  new AppError(404, message, code)
export const conflict = (message, code = 'CONFLICT') => new AppError(409, message, code)
export const gone = (message, code = 'GONE') => new AppError(410, message, code)
export const validationFailed = (details) =>
  new AppError(422, 'Some fields are not valid.', 'VALIDATION', details)
