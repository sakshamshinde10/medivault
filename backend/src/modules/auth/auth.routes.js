import { Router } from 'express'
import { asyncHandler } from '../../lib/asyncHandler.js'
import { requireAllowedOrigin, requireAuth } from '../../middleware/auth.js'
import { strictLimiter } from '../../middleware/rateLimit.js'
import { validate } from '../../middleware/validate.js'
import { checkResetSchema, enrollPhoneSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from './auth.schema.js'
import { createAuthService } from './auth.service.js'
import { createPasswordResetService } from './passwordReset.service.js'

const COOKIE = 'mv_rt'
const COOKIE_PATH = '/api/v1/auth' // the browser only sends it to the auth routes

export function authRoutes(config, deps) {
  const router = Router()
  const service = createAuthService(config)
  const recovery = createPasswordResetService(config, deps)
  const limiter = strictLimiter(config)
  const resetLimiter = strictLimiter(config)
  const sameOrigin = requireAllowedOrigin(config)

  const cookieOptions = {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: config.auth.cookieSameSite,
    path: COOKIE_PATH,
  }
  const ctxOf = (req) => ({ userAgent: req.headers['user-agent'] })
  const respond = (res, status, { user, token, refreshToken, stayLoggedIn, expiresAt }) => {
    res.cookie(COOKIE, refreshToken, {
      ...cookieOptions,
      ...(stayLoggedIn ? { maxAge: Math.max(0, +expiresAt - Date.now()) } : {}),
    })
    res.status(status).json({ user, token, stayLoggedIn })
  }

  router.post(
    '/forgot-password', sameOrigin, resetLimiter, validate({ body: forgotPasswordSchema }),
    asyncHandler(async (req, res) => {
      await recovery.request(req.body.email, req.ip, req.body.language)
      res.status(202).json({ ok: true })
    }),
  )
  router.post(
    '/reset-password/check', sameOrigin, resetLimiter, validate({ body: checkResetSchema }),
    asyncHandler(async (req, res) => {
      await recovery.check(req.body.token, req.ip)
      res.json({ ok: true })
    }),
  )
  router.post(
    '/reset-password', sameOrigin, resetLimiter, validate({ body: resetPasswordSchema }),
    asyncHandler(async (req, res) => {
      await recovery.reset(req.body, req.ip)
      res.clearCookie(COOKIE, cookieOptions)
      res.json({ ok: true })
    }),
  )
  router.post(
    '/register',
    limiter,
    validate({ body: registerSchema }),
    asyncHandler(async (req, res) =>
      respond(res, 201, await service.register(req.body, ctxOf(req))),
    ),
  )

  router.post(
    '/login',
    limiter,
    validate({ body: loginSchema }),
    asyncHandler(async (req, res) => respond(res, 200, await service.login(req.body, ctxOf(req)))),
  )

  router.post(
    '/enroll-phone',
    limiter,
    validate({ body: enrollPhoneSchema }),
    asyncHandler(async (req, res) =>
      respond(res, 200, await service.enrollPhone(req.body, ctxOf(req))),
    ),
  )

  router.post(
    '/refresh',
    sameOrigin,
    limiter,
    asyncHandler(async (req, res) => {
      try {
        respond(res, 200, await service.refresh(req.cookies?.[COOKIE], ctxOf(req)))
      } catch (err) {
        res.clearCookie(COOKIE, cookieOptions)
        throw err
      }
    }),
  )

  router.post(
    '/logout',
    sameOrigin,
    asyncHandler(async (req, res) => {
      await service.logout(req.cookies?.[COOKIE])
      res.clearCookie(COOKIE, cookieOptions)
      res.json({ ok: true })
    }),
  )

  router.get(
    '/me',
    requireAuth(config, { includeUser: true }),
    asyncHandler(async (req, res) => res.json({ user: await service.me(req.authUser) })),
  )

  return { router, recovery }
}
