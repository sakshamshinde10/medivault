import { ApiError } from './ApiError'

/*
 * The viewing session (or the reason there is none) for the request being handled. The mock
 * router sets it before calling a handler; the permission gate reads it. Mirrors the backend's
 * request context, so the same rule holds in both: reading a patient's records needs a session.
 */
let current = { session: null, error: null }

export const setViewing = (viewing) => {
  current = viewing
}

export const gate = (share) => {
  if (current.error) throw current.error
  if (!current.session || current.session.shareId !== share.id) {
    throw new ApiError(
      403,
      'Open this record again with the patient’s QR code or share code.',
      'SESSION_REQUIRED',
    )
  }
  return current.session
}
