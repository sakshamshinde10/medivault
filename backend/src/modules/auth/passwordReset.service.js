import { createHmac, randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import { AppError } from '../../lib/errors.js'
import { hashPassword } from '../../lib/password.js'
import { hashToken } from '../../lib/tokens.js'
import { ViewSession } from '../sharing/session.model.js'
import { RefreshSession } from './refreshSession.model.js'
import { ResetThrottle } from './resetThrottle.model.js'
import { User } from './user.model.js'

const MINUTE = 60_000
const VALID_FOR = 15 * MINUTE
const invalid = () => new AppError(400, 'This password reset link is invalid or has expired.', 'RESET_INVALID')
const rateLimited = () => new AppError(429, 'Please wait before trying again.', 'RESET_RATE_LIMITED')

const messages = {
  en: ['Reset your MedPass password', 'Open this link within 15 minutes. If you did not request a reset, ignore this email.'],
  hi: ['अपना MedPass पासवर्ड रीसेट करें', 'यह लिंक 15 मिनट के अंदर खोलें। अगर आपने रीसेट नहीं माँगा, तो इस ईमेल को अनदेखा करें।'],
  mr: ['तुमचा MedPass पासवर्ड रीसेट करा', 'ही लिंक 15 मिनिटांत उघडा. तुम्ही रीसेटची विनंती केली नसेल, तर हा ईमेल दुर्लक्षित करा.'],
}

function resendMailer({ apiKey, from }) {
  return async ({ to, link, language }) => {
    const [subject, instruction] = messages[language] ?? messages.en
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from, to: [to], subject,
        text: `${instruction}\n\n${link}`,
      }),
    })
    await response.body?.cancel()
    if (!response.ok) throw new Error('Reset email provider did not accept the message')
  }
}

export function createPasswordResetService(config, { logger, mailer, now = Date.now } = {}) {
  const delivery = mailer ?? (config.passwordReset && resendMailer(config.passwordReset))
  const jobs = new Set()

  const key = (purpose, value) => createHmac('sha256', config.auth.accessSecret)
    .update(`password-reset:${purpose}:${value}`).digest('hex')

  async function allow(purpose, value, windowMs, limit) {
    const start = Math.floor(now() / windowMs) * windowMs
    const _id = key(purpose, `${start}:${value}`)
    const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(start + windowMs) } }
    const options = { upsert: true, returnDocument: 'after', setDefaultsOnInsert: false }
    let row
    try {
      row = await ResetThrottle.findOneAndUpdate({ _id }, update, options).lean()
    } catch (error) {
      if (error.code !== 11000) throw error
      row = await ResetThrottle.findOneAndUpdate({ _id }, update, { ...options, upsert: false }).lean()
    }
    return Boolean(row && row.count <= limit)
  }

  async function request(email, ip, language = 'en') {
    if (!await allow('request-ip', ip, 15 * MINUTE, 12)) throw rateLimited()
    if (!delivery || !config.passwordReset) {
      throw new AppError(503, 'Password recovery is unavailable right now.', 'RESET_UNAVAILABLE')
    }
    if (!await allow('request-address', email, VALID_FOR, 3)) return
    // A rolling cooldown, distinct from fixed-window limits. Duplicate-key writes are the
    // expected outcome while a reservation with the same key is still live.
    const _id = key('cooldown', email)
    try {
      await ResetThrottle.updateOne(
        { _id, expiresAt: mongoose.trusted({ $lte: new Date(now()) }) },
        { $set: { expiresAt: new Date(now() + MINUTE) } },
        { upsert: true },
      )
    } catch (error) {
      if (error.code !== 11000) throw error
      return
    }
    if (jobs.size >= 16) return
    // Account lookup and transport happen after the same public response for either address.
    const job = new Promise((resolve) => setImmediate(resolve)).then(async () => {
      const token = randomBytes(32).toString('base64url')
      const expiresAt = new Date(now() + VALID_FOR)
      const user = await User.findOneAndUpdate(
        { email },
        { resetTokenHash: hashToken(token), resetExpiresAt: expiresAt },
      ).select('_id').lean()
      if (!user) return
      const link = new URL('/reset-password', config.passwordReset.frontendUrl)
      link.hash = new URLSearchParams({ token }).toString()
      await delivery({ to: email, link: link.toString(), language })
      logger?.info('password reset email accepted by transport')
    }).catch(() => logger?.warn('password reset delivery failed'))
    jobs.add(job)
    void job.finally(() => jobs.delete(job))
  }

  const filter = (token) => ({
    resetTokenHash: hashToken(token),
    resetExpiresAt: mongoose.trusted({ $gt: new Date(now()) }),
  })

  async function check(token, ip) {
    if (!await allow('validate-ip', ip, VALID_FOR, 30)) throw rateLimited()
    if (!await User.exists(filter(token))) throw invalid()
  }

  async function reset({ token, password }, ip) {
    if (!await allow('complete-ip', ip, VALID_FOR, 10)) throw rateLimited()
    if (!await User.exists(filter(token))) throw invalid()
    const passwordHash = await hashPassword(password, config.auth.bcryptCost)
    const user = await User.findOneAndUpdate(filter(token), {
      $set: { passwordHash }, $unset: { resetTokenHash: 1, resetExpiresAt: 1 }, $inc: { authVersion: 1 },
    }, { returnDocument: 'after' }).select('role authVersion').lean()
    if (!user) throw invalid()
    const revokedAt = new Date(now())
    const older = mongoose.trusted({ $lt: user.authVersion })
    await Promise.all([
      RefreshSession.updateMany({
        userId: user._id, revokedAt: null, $or: [{ authVersion: older }, { authVersion: null }],
      }, { revokedAt }),
      user.role === 'doctor' && ViewSession.updateMany({
        doctorId: user._id, status: 'active',
        $or: [{ doctorAuthVersion: older }, { doctorAuthVersion: null }],
      }, { status: 'revoked', endedAt: revokedAt }),
    ]).catch(() => logger?.warn('password reset session cleanup failed'))
    logger?.info('password reset completed')
  }

  return { request, check, reset, settled: () => Promise.all([...jobs]) }
}
