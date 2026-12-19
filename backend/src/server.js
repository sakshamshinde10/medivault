import dns from 'dns'
import pino from 'pino'
import { createApp } from './app.js'
import { loadConfig } from './config/env.js'
import { connectDb, disconnectDb } from './db/connect.js'
import { MedicalDocument } from './modules/documents/document.model.js'

// Atlas (mongodb+srv://) needs a DNS SRV lookup, which some local resolvers refuse. Use public DNS.
dns.setServers(['8.8.8.8', '8.8.4.4'])

const config = loadConfig()
const logger = pino({
  level: config.logLevel,
  ...(config.isProd ? {} : { transport: { target: 'pino-pretty', options: { colorize: true } } }),
})

try {
  await connectDb(config.mongoUri, logger)
} catch (err) {
  logger.fatal({ err: err.message }, 'Could not connect to MongoDB')
  process.exit(1)
}

const app = createApp(config, { logger })
try {
  await app.locals.storage.ensureBucket(config.maxUploadBytes)
} catch (err) {
  logger.fatal({ err: err.message }, 'Could not reach file storage')
  process.exit(1)
}
await app.locals.documents.recoverInterrupted()
// Bring the search index in line with existing documents (first run, or after the table was created).
for (const patientId of await MedicalDocument.distinct('patientId')) {
  app.locals.assistant.scheduleReindex(patientId)
}
const server = app.listen(config.port, () => {
  logger.info(`MediVault API listening on http://localhost:${config.port}/api/v1`)
})

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down`)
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
