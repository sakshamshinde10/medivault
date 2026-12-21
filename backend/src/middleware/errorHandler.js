import { AppError } from '../lib/errors.js'

export function notFoundHandler(_req, _res, next) {
  next(new AppError(404, 'That endpoint does not exist.', 'ROUTE_NOT_FOUND'))
}

/** One error shape for every failure: { message, code, details? }. Never leaks internals. */
export const errorHandler = (config) => (err, req, res, _next) => {
  let error = err

  if (err?.type === 'entity.parse.failed') {
    error = new AppError(400, 'The request body is not valid JSON.', 'BAD_JSON')
  } else if (err?.type === 'entity.too.large') {
    error = new AppError(413, 'The request is too large.', 'PAYLOAD_TOO_LARGE')
  } else if (err?.name === 'CastError') {
    error = new AppError(404, 'Not found.', 'NOT_FOUND')
  }

  if (error instanceof AppError) {
    if (error.status >= 500) req.log.error({ err: error }, 'request failed')
    return res.status(error.status).json({
      message: error.message,
      code: error.code,
      ...(error.details ? { details: error.details } : {}),
    })
  }

  const isAuth = req.originalUrl.startsWith('/api/v1/auth/')
  req.log.error(isAuth ? { errorType: error?.name } : { err: error }, 'unhandled error')
  return res.status(500).json({
    message: 'Something went wrong on our side. Please try again.',
    code: 'INTERNAL',
    ...(config.isProd || isAuth ? {} : { debug: String(error?.message ?? error) }),
  })
}
