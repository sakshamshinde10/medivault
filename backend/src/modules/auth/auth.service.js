import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'
import { conflict, unauthorized } from '../../lib/errors.js'
import { hashPassword, verifyPassword } from '../../lib/password.js'
import { hashToken, newRefreshToken, signAccessToken } from '../../lib/tokens.js'
import { RefreshSession } from './refreshSession.model.js'
import { User, ensurePatientCode, generatePatientCode, publicUser } from './user.model.js'

export function createAuthService(config) {
  const { bcryptCost, refreshTtlSeconds } = config.auth

  const phoneTaken = () =>
    conflict('This phone number is already linked to an account.', 'PHONE_TAKEN')

  /** Opens (or continues) a refresh-token chain and returns both tokens. */
  async function issueSession(
    user,
    {
      family = randomUUID(),
      userAgent,
      stayLoggedIn = false,
      expiresAt = new Date(Date.now() + refreshTtlSeconds * 1000),
    } = {},
  ) {
    const refreshToken = newRefreshToken()
    await RefreshSession.create({
      userId: user.id,
      family,
      tokenHash: hashToken(refreshToken),
      expiresAt,
      stayLoggedIn,
      userAgent: userAgent?.slice(0, 200),
    })
    return {
      user: publicUser(user),
      token: signAccessToken(config, user),
      refreshToken,
      stayLoggedIn,
      expiresAt,
    }
  }

  const revokeFamily = (family) =>
    RefreshSession.updateMany({ family, revokedAt: null }, { revokedAt: new Date() })

  return {
    async register(input, ctx) {
      const passwordHash = await hashPassword(input.password, bcryptCost)
      let user
      for (let attempt = 0; attempt < 5 && !user; attempt++) {
        const doc = {
          name: input.name,
          email: input.email,
          phoneNumber: input.phoneNumber,
          role: input.role,
          passwordHash,
          ...(input.role === 'patient' ? { patientCode: generatePatientCode() } : {}),
          ...(input.role === 'doctor' ? { registrationNumber: input.registrationNumber } : {}),
        }
        try {
          user = await User.create(doc)
        } catch (err) {
          if (err?.code === 11000) {
            if (err?.keyPattern?.patientCode) continue
            if (err?.keyPattern?.phoneNumber) throw phoneTaken()
            throw conflict('An account with this email already exists.', 'EMAIL_TAKEN')
          }
          throw err
        }
      }
      if (!user) throw conflict('Could not generate a unique Patient ID. Please try again.')
      return issueSession(user, ctx)
    },

    async login({ phoneNumber, password, stayLoggedIn }, ctx) {
      let user = await User.findOne({ phoneNumber }).select('+passwordHash')
      const ok = await verifyPassword(password, user?.passwordHash, bcryptCost)
      if (!user || !ok) {
        throw unauthorized('Phone number or password is incorrect.', 'INVALID_CREDENTIALS')
      }
      user = await ensurePatientCode(user)
      return issueSession(user, { ...ctx, stayLoggedIn })
    },

    async enrollPhone({ email, phoneNumber, password, stayLoggedIn }, ctx) {
      const missingPhone = mongoose.trusted({ $exists: false })
      const user = await User.findOne({ email, phoneNumber: missingPhone }).select('+passwordHash')
      const ok = await verifyPassword(password, user?.passwordHash, bcryptCost)
      const invalid = () =>
        unauthorized('Could not set up phone sign-in for this account.', 'ENROLL_FAILED')
      if (!user || !ok) throw invalid()

      let updated
      try {
        updated = await User.findOneAndUpdate(
          { _id: user._id, phoneNumber: missingPhone },
          { $set: { phoneNumber } },
          { returnDocument: 'after' },
        )
      } catch (error) {
        if (error?.code === 11000 && error?.keyPattern?.phoneNumber) throw phoneTaken()
        throw error
      }
      if (!updated) throw invalid()
      return issueSession(await ensurePatientCode(updated), { ...ctx, stayLoggedIn })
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
      let user = await User.findById(session.userId)
      if (!user) throw unauthorized('Please sign in again.', 'INVALID_REFRESH')
      user = await ensurePatientCode(user)
      return issueSession(user, {
        ...ctx,
        family: session.family,
        stayLoggedIn: session.stayLoggedIn,
        expiresAt: session.expiresAt,
      })
    },

    async logout(rawToken) {
      if (!rawToken) return
      const session = await RefreshSession.findOne({ tokenHash: hashToken(rawToken) })
      if (session) await revokeFamily(session.family)
    },

    async me(userId) {
      let user = await User.findById(userId)
      if (!user) throw unauthorized('Your account no longer exists.', 'UNAUTHENTICATED')
      user = await ensurePatientCode(user)
      return publicUser(user)
    },
  }
}
