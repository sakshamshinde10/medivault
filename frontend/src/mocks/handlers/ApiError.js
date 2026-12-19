/** Thrown by mock handlers; mirrors the error shape the real API will return. */
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}
