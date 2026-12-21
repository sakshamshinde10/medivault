import { forbidden, unauthorized } from '../lib/errors.js'
import { verifyAccessToken } from '../lib/tokens.js'
import { User } from '../modules/auth/user.model.js'

/** Requires a valid access token. Sets req.auth = { id, role }. */
export const requireAuth = (config, { includeUser = false } = {}) => async (req, _res, next) => {
  if (req.auth) return next()
  const header = req.headers.authorization ?? ''
  const [scheme, token] = header.split(' ')
  if (scheme !== 'Bearer' || !token) return next(unauthorized())
  try {
    const claims = verifyAccessToken(config, token)
    const fields = 'authVersion role' +
      (includeUser ? ' name email phoneNumber patientCode registrationNumber preferences profileComplete' : '')
    const user = await User.findById(claims.id).select(fields).lean()
    if (!user || user.role !== claims.role || (user.authVersion ?? 0) !== claims.version) {
      return next(unauthorized('Please sign in again.', 'AUTH_REVOKED'))
    }
    req.auth = claims
    if (includeUser) req.authUser = user
    return next()
  } catch (err) {
    return next(err)
  }
}

/** Must follow requireAuth. A doctor token can never reach a patient route, or the reverse. */
export const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.auth?.role)
      ? next()
      : next(forbidden('This area is not available for your account type.', 'WRONG_ROLE'))

/**
 * Cookie-authenticated routes (refresh, logout) are the CSRF-sensitive ones. Browsers always send
 * Origin on cross-site requests, so reject any that isn't on the allow-list.
 */
export const requireAllowedOrigin = (config) => (req, _res, next) => {
  const origin = req.headers.origin
  if (origin && !config.corsOrigins.includes(origin)) {
    return next(forbidden('This request origin is not allowed.', 'ORIGIN_NOT_ALLOWED'))
  }
  return next()
}
