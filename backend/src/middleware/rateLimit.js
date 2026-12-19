import { rateLimit } from 'express-rate-limit'

const limiter = ({ windowMs, limit, code, message, config }) =>
  rateLimit({
    // Automated tests hit the same routes hundreds of times; limiter logic is tested on its own.
    skip: () => Boolean(config?.isTest),
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ message, code }),
  })

/** Whole API: generous, stops runaway clients. */
export const apiLimiter = (config) =>
  limiter({
    config,
    windowMs: 60_000,
    limit: 300,
    code: 'RATE_LIMITED',
    message: 'Too many requests. Please slow down and try again shortly.',
  })

/** Sign-in and share-code redemption: tight, because these are guessable surfaces. */
export const strictLimiter = (config) =>
  limiter({
    config,
    limit: 20,
    windowMs: 15 * 60_000,
    code: 'RATE_LIMITED',
    message: 'Too many attempts. Please wait a few minutes and try again.',
  })

/** Model-backed endpoints cost money and time: a patient does not need more than this. */
export const aiLimiter = (config) =>
  limiter({
    config,
    windowMs: 10 * 60_000,
    limit: 40,
    code: 'RATE_LIMITED',
    message: 'You have asked for many explanations. Please wait a few minutes and try again.',
  })
