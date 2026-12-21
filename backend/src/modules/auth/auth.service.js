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
      authVersion = user.authVersion ?? 0,
      expiresAt = new Date(Date.now() + refreshTtlSeconds * 1000),
    } = {},
  ) {
    const refreshToken = newRefreshToken()
    await RefreshSession.create({
      userId: user.id,
      authVersion,
      family,
      tokenHash: hashToken(refreshToken),
      expiresAt,
      stayLoggedIn,
      userAgent: userAgent?.slice(0, 200),
    })
    return {
      user: publicUser(user),
      token: signAccessToken(config, user, authVersion),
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
          ...(input.role === 'patient' ? { patientCode: generatePatientCode(), profileComplete: false } : {}),
          ...(input.role === 'doctor' ? { registrationNumber: input.registrationNumber } : {}),
        }
        const candidate = new User(doc)
        try {
          await candidate.validate()
          // Prepare the session first. Its credential is returned only after the account exists.
          const session = await issueSession(candidate, ctx)
          try {
            user = await candidate.save()
            return session
          } catch (error) {
            await RefreshSession.deleteOne({ tokenHash: hashToken(session.refreshToken) })
            throw error
          }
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
    },

    async login({ phoneNumber, password, stayLoggedIn }, ctx) {
      let user = await User.findOne({ phoneNumber }).select('+passwordHash')
      const ok = await verifyPassword(password, user?.passwordHash, bcryptCost)
      if (!user || !ok) {
        throw unauthorized('Phone number or password is incorrect.', 'INVALID_CREDENTIALS')
      }
      const authVersion = user.authVersion ?? 0
      user = await ensurePatientCode(user)
      return issueSession(user, { ...ctx, stayLoggedIn, authVersion })
    },

    async enrollPhone({ email, phoneNumber, password, stayLoggedIn }, ctx) {
      const missingPhone = mongoose.trusted({ $exists: false })
      const user = await User.findOne({ email, phoneNumber: missingPhone }).select('+passwordHash')
      const ok = await verifyPassword(password, user?.passwordHash, bcryptCost)
      const invalid = () =>
        unauthorized('Could not set up phone sign-in for this account.', 'ENROLL_FAILED')
      if (!user || !ok) throw invalid()
      const authVersion = user.authVersion ?? 0

      let updated
      try {
        updated = await User.findOneAndUpdate(
          { _id: user._id, phoneNumber: missingPhone, ...(authVersion === 0
            ? { $or: [{ authVersion: 0 }, { authVersion: null }] }
            : { authVersion }) },
          { $set: { phoneNumber } },
          { returnDocument: 'after' },
        )
      } catch (error) {
        if (error?.code === 11000 && error?.keyPattern?.phoneNumber) throw phoneTaken()
        throw error
      }
      if (!updated) throw invalid()
      return issueSession(await ensurePatientCode(updated), { ...ctx, stayLoggedIn, authVersion })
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
      if (!user || (user.authVersion ?? 0) !== (session.authVersion ?? 0)) {
        throw unauthorized('Please sign in again.', 'INVALID_REFRESH')
      }
      user = await ensurePatientCode(user)
      return issueSession(user, {
        ...ctx,
        family: session.family,
        stayLoggedIn: session.stayLoggedIn,
        expiresAt: session.expiresAt,
        authVersion: session.authVersion ?? 0,
      })
    },

    async logout(rawToken) {
      if (!rawToken) return
      const session = await RefreshSession.findOne({ tokenHash: hashToken(rawToken) })
      if (session) await revokeFamily(session.family)
    },

    async me(user) {
      return publicUser(await ensurePatientCode(user))
    },
  }
}
