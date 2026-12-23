import dns from 'dns'
import pino from 'pino'
import { createApp } from './app.js'
import { loadConfig } from './config/env.js'
import { connectDb, disconnectDb } from './db/connect.js'

// Atlas (mongodb+srv://) needs a DNS SRV lookup, which some local resolvers refuse. Use public DNS.
dns.setServers(['8.8.8.8', '8.8.4.4'])

const config = loadConfig()
const logger = pino({
  level: config.logLevel,
  ...(config.isProd ? {} : { transport: { target: 'pino-pretty', options: { colorize: true } } }),
})

const dbStarted = performance.now()
try {
  await connectDb(config.mongoUri, logger)
} catch (err) {
  logger.fatal({ errorType: err.name }, 'Could not connect to MongoDB')
  process.exit(1)
}
logger.info({ durationMs: Math.round(performance.now() - dbStarted) }, 'MongoDB startup complete')

const app = createApp(config, { logger })
const server = app.listen(config.port, () => {
  logger.info(`MedPass API listening on http://localhost:${config.port}/api/v1`)
  // Picks up OCR jobs left over from before a restart, then keeps checking for due retries.
  void app.locals.ocr.worker.start()
  void app.locals.documents.recoverInterrupted().catch(() => logger.warn('Document recovery check failed'))
})

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down`)
  app.locals.ocr.worker.stop()
  server.close(async () => {
    await disconnectDb()
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10_000).unref()
}
process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaught exception')
  process.exit(1) // let the platform restart a clean process
})
process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandled rejection'))
