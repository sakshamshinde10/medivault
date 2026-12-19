/** A document that cannot be processed, with a code the UI turns into a message. */
export class ProcessingError extends Error {
  constructor(code, message = code) {
    super(message)
    this.name = 'ProcessingError'
    this.code = code
  }
}
