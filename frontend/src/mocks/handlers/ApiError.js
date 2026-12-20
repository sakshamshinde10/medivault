/** Thrown by mock handlers; mirrors the error shape the real API will return. */
export class ApiError extends Error {
  constructor(status, message, code, details) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}
