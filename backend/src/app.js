import { randomUUID } from 'node:crypto'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import pino from 'pino'
import pinoHttp from 'pino-http'
import { createGroqProvider } from './ai/providers/groq.js'
import { createGeminiProvider, createUnavailableProvider } from './ai/providers/gemini.js'
import { createMemoryVectorStore, createSupabaseVectorStore } from './ai/retrieval/vectorStore.js'
import { createJobQueue } from './lib/jobQueue.js'
import { createSupabaseStorage } from './lib/supabaseStorage.js'
import { createLocalStorage } from './lib/storage.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { aiLimiter, apiLimiter, strictLimiter } from './middleware/rateLimit.js'
import { assistantRoutes } from './modules/assistant/assistant.routes.js'
import { createAssistantService } from './modules/assistant/assistant.service.js'
import { authRoutes } from './modules/auth/auth.routes.js'
import { createDocumentService } from './modules/documents/document.service.js'
import { documentRoutes } from './modules/documents/document.routes.js'
import { createHealthService } from './modules/health/health.service.js'
import { healthRoutes } from './modules/health/health.routes.js'
import { doctorRoutes } from './modules/doctor/doctor.routes.js'
import { createExternalLookup } from './modules/medicines/external.js'
import { createDoctorService } from './modules/doctor/doctor.service.js'
import { recordAudit } from './modules/doctor/doctor.model.js'
import { createSessionService } from './modules/sharing/session.service.js'
import { sessionRoutes, viewingContext } from './modules/sharing/session.routes.js'
import { shareRoutes } from './modules/sharing/share.routes.js'
import { createShareService } from './modules/sharing/share.service.js'
import { profileRoutes } from './modules/profile/profile.routes.js'
import { systemRoutes } from './modules/system/system.routes.js'

/**
 * Builds the Express app. Takes its config and dependencies as arguments so tests can build an
 * isolated instance. Feature routers are mounted under /api/v1 as each step lands.
 */
export function createApp(config, deps = {}) {
  const logger = deps.logger ?? pino({ level: config.logLevel })

  const queue = deps.queue ?? createJobQueue(2)
  const { url: supaUrl, serviceKey, bucket } = config.supabase
  const storage =
    deps.storage ??
    (supaUrl && serviceKey
      ? createSupabaseStorage({ url: supaUrl, serviceKey, bucket })
      : createLocalStorage(config.uploadDir))
  const extractor =
    deps.extractor ??
    (config.geminiApiKey ||
    config.gemini?.extraction?.apiKey ||
    config.gemini?.chat?.apiKey ||
    config.gemini?.embedding?.apiKey
      ? createGeminiProvider({
          apiKey: config.geminiApiKey,
          model: config.geminiModel,
          tasks: config.gemini,
          logger,
        })
      : createUnavailableProvider())
  // Text tasks may be routed to Groq, but only by explicit choice and only if it is configured.
  const textProvider =
    config.chatProvider === 'groq' && config.groq.apiKey && config.groq.model
      ? {
          ...extractor,
          ...createGroqProvider({ ...config.groq, logger }),
          embed: extractor.embed,
          extract: extractor.extract,
        }
      : extractor
  const health = createHealthService({ writer: textProvider })
  const vectors =
    deps.vectors ??
    (supaUrl && serviceKey
      ? createSupabaseVectorStore({ url: supaUrl, serviceKey })
      : createMemoryVectorStore())
  const assistant = createAssistantService({ ai: textProvider, vectors, logger })
  const documents = createDocumentService({
    storage,
    extractor,
    queue,
    logger,
    onChange: async (patientId) => {
      await health.syncConflicts(patientId)
      assistant.scheduleReindex(patientId) // search index follows in the background
    },
  })

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1) // behind one reverse proxy (Render, Railway ...): real client IPs

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.headers['x-request-id'] ?? randomUUID()
        res.setHeader('x-request-id', id)
        return id
      },
      // Method, path and status only. Bodies and headers can hold medical data and tokens.
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url?.split('?')[0] }),
        res: (res) => ({ status: res.statusCode }),
      },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : 'info'),
      autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
    }),
  )
  app.use(helmet())
  // Medical data: browsers and proxies must not keep copies of API responses.
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    next()
  })
  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header = same-origin or a non-browser client (curl, health checks).
        if (!origin || config.corsOrigins.includes(origin)) return callback(null, true)
        return callback(null, false)
      },
      credentials: true,
    }),
  )
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())
  app.use('/api/v1', apiLimiter(config))

  app.use('/api/v1', systemRoutes({ vectors }))
  app.use('/api/v1/auth', authRoutes(config))
  app.use('/api/v1/patient', profileRoutes(config))

  app.use('/api/v1', healthRoutes(config, health, aiLimiter(config)))
  const clock = deps.now ?? (() => new Date())
  const shareService = createShareService({
    now: clock,
    audit: (doctorId, share, type, extra) =>
      recordAudit(doctorId, share, type, { ...extra, at: clock() }),
  })
  const sessionService = createSessionService({
    config,
    now: clock,
    shares: shareService,
    storage,
  })
  const viewing = viewingContext(sessionService)
  app.use('/api/v1', sessionRoutes(config, sessionService, strictLimiter(config)))
  app.use('/api/v1', shareRoutes(config, shareService, strictLimiter(config), viewing))
  app.use(
    '/api/v1',
    doctorRoutes(
      config,
      createDoctorService({
        shares: shareService,
        external:
          deps.external ?? createExternalLookup({ enabled: config.medicine.externalLookup }),
        ai: textProvider,
        now: clock,
      }),
      viewing,
      aiLimiter(config),
    ),
  )
  app.use('/api/v1/chat', assistantRoutes(config, assistant, aiLimiter(config)))
  app.use('/api/v1/documents', documentRoutes(config, documents))

  app.use(notFoundHandler)
  app.use(errorHandler(config))
  app.locals.storage = storage
  app.locals.documents = documents
  app.locals.queue = queue
  app.locals.assistant = assistant
  return app
}
