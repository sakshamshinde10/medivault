import { createHash, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { unauthorized } from './errors.js'

export const signAccessToken = (config, user, version = user.authVersion ?? 0) =>
  jwt.sign({ role: user.role, version }, config.auth.accessSecret, {
    subject: user.id,
    expiresIn: config.auth.accessTtlSeconds,
    algorithm: 'HS256',
  })

export function verifyAccessToken(config, token) {
  try {
    const p = jwt.verify(token, config.auth.accessSecret, { algorithms: ['HS256'] })
    return { id: p.sub, role: p.role, version: p.version ?? 0 }
  } catch (err) {
    // The frontend refreshes silently on TOKEN_EXPIRED and signs out on anything else.
    if (err.name === 'TokenExpiredError')
      throw unauthorized('Your session has expired.', 'TOKEN_EXPIRED')
    throw unauthorized('Your session is not valid.', 'UNAUTHENTICATED')
  }
}

/** Refresh tokens are random, opaque and stored only as a hash. */
export const newRefreshToken = () => randomBytes(48).toString('base64url')
export const hashToken = (token) => createHash('sha256').update(token).digest('hex')
