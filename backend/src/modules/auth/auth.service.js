import { randomUUID } from 'node:crypto'
import { conflict, unauthorized } from '../../lib/errors.js'
import { hashPassword, verifyPassword } from '../../lib/password.js'
import { hashToken, newRefreshToken, signAccessToken } from '../../lib/tokens.js'
import { RefreshSession } from './refreshSession.model.js'
import { User, publicUser } from './user.model.js'

export function createAuthService(config) {
  const { bcryptCost, refreshTtlSeconds } = config.auth

  /** Opens (or continues) a refresh-token chain and returns both tokens. */
  async function issueSession(user, { family = randomUUID(), userAgent } = {}) {
    const refreshToken = newRefreshToken()
    await RefreshSession.create({
      userId: user.id,
      family,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + refreshTtlSeconds * 1000),
      userAgent: userAgent?.slice(0, 200),
    })
    return { user: publicUser(user), token: signAccessToken(config, user), refreshToken }
  }

  const revokeFamily = (family) =>
    RefreshSession.updateMany({ family, revokedAt: null }, { revokedAt: new Date() })

  return {
    async register(input, ctx) {
      const doc = {
        name: input.name,
        email: input.email,
        role: input.role,
        passwordHash: await hashPassword(input.password, bcryptCost),
        ...(input.role === 'doctor' ? { registrationNumber: input.registrationNumber } : {}),
      }
      let user
      try {
        user = await User.create(doc)
      } catch (err) {
        if (err?.code === 11000) {
          throw conflict('An account with this email already exists.', 'EMAIL_TAKEN')
        }
        throw err
      }
      return issueSession(user, ctx)
    },

    async login({ email, password }, ctx) {
      const user = await User.findOne({ email }).select('+passwordHash')
      const ok = await verifyPassword(password, user?.passwordHash, bcryptCost)
      if (!user || !ok) {
        throw unauthorized('Email or password is incorrect.', 'INVALID_CREDENTIALS')
      }
      return issueSession(user, ctx)
    },

    /** Rotates the refresh token. A token used twice means it leaked: kill the whole chain. */
    async refresh(rawToken, ctx) {
      if (!rawToken) throw unauthorized('Please sign in again.', 'NO_REFRESH')
      const tokenHash = hashToken(rawToken)
      const session = await RefreshSession.findOneAndUpdate(
        { tokenHash, revokedAt: null },
        { revokedAt: new Date() },
      )
      if (!session) {
        const known = await RefreshSession.findOne({ tokenHash })
        if (known) await revokeFamily(known.family)
        throw unauthorized('Please sign in again.', 'INVALID_REFRESH')
      }
      if (session.expiresAt < new Date()) {
        throw unauthorized('Please sign in again.', 'INVALID_REFRESH')
      }
      const user = await User.findById(session.userId)
      if (!user) throw unauthorized('Please sign in again.', 'INVALID_REFRESH')
      return issueSession(user, { family: session.family, userAgent: ctx?.userAgent })
    },

    async logout(rawToken) {
      if (!rawToken) return
      const session = await RefreshSession.findOne({ tokenHash: hashToken(rawToken) })
      if (session) await revokeFamily(session.family)
    },

    async me(userId) {
      const user = await User.findById(userId)
      if (!user) throw unauthorized('Your account no longer exists.', 'UNAUTHENTICATED')
      return publicUser(user)
    },
  }
}
