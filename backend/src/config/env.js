import { z } from 'zod'

const emptyToUndefined = (v) => (v === '' ? undefined : v)
const optional = (schema) => z.preprocess(emptyToUndefined, schema.optional())

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    MONGODB_URI: optional(z.string().min(1)),
    GEMINI_API_KEY: optional(z.string()),
    GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
    // Optional per-task credentials and models. Each falls back to GEMINI_API_KEY / GEMINI_MODEL.
    GEMINI_EXTRACTION_API_KEY: optional(z.string()),
    GEMINI_CHAT_API_KEY: optional(z.string()),
    GEMINI_EMBEDDING_API_KEY: optional(z.string()),
    GEMINI_AGENT_API_KEY: optional(z.string()),
    GEMINI_EXTRACTION_MODEL: optional(z.string()),
    GEMINI_CHAT_MODEL: optional(z.string()),
    GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
    // Optional public reference lookups (RxNorm, openFDA) for the doctor's medicine review.
    MEDICINE_EXTERNAL_LOOKUP: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    // Optional Groq for the fast text tasks (answers, explanations). Used only when selected.
    GROQ_API_KEY: optional(z.string()),
    GROQ_MODEL: optional(z.string()),
    AI_CHAT_PROVIDER: z.enum(['gemini', 'groq']).default('gemini'),
    // Prescription OCR. Google Vision is optional: without it only the Gemini reading is used.
    OCR_PROVIDER: z.enum(['google-vision']).default('google-vision'),
    GOOGLE_VISION_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    GOOGLE_CLOUD_PROJECT: optional(z.string()),
    GOOGLE_VISION_CREDENTIALS_JSON: optional(z.string()),
    GOOGLE_APPLICATION_CREDENTIALS: optional(z.string()),
    OCR_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(3),
    OCR_MAX_REGION_PASSES: z.coerce.number().int().min(0).max(8).default(4),
    OCR_MAX_PDF_PAGES: z.coerce.number().int().min(1).max(15).default(5),
    OCR_TIMEOUT_MS: z.coerce.number().int().min(10_000).max(600_000).default(150_000),
    OCR_MAX_CONCURRENT_JOBS: z.coerce.number().int().min(1).max(8).default(2),
    MEDICINE_DICTIONARY_PATH: optional(z.string()),
    UPLOAD_DIR: z.string().default('uploads'),
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    SUPABASE_BUCKET: z.string().default('documents'),
    MAX_UPLOAD_MB: z.coerce.number().min(1).max(25).default(15),
    JWT_ACCESS_SECRET: optional(z.string().min(32, 'must be at least 32 characters')),
    // AES-256-GCM envelope encryption KEK (32 bytes base64 or 64-char hex). Required in production.
    ENCRYPTION_MASTER_KEY: optional(z.string().min(32)),
    ENCRYPTION_KEY_ID: z.string().default('v1'),
    ENCRYPTION_PREVIOUS_KEYS: optional(z.string()),
    ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    BCRYPT_COST: z.coerce.number().int().min(4).max(14).optional(),
    RESEND_API_KEY: optional(z.string().min(1)),
    PASSWORD_RESET_FROM: optional(z.string().max(254)),
    PASSWORD_RESET_FRONTEND_URL: optional(z.url()),
  })
  // The signing secret is mandatory everywhere except automated tests.
  .refine((v) => v.NODE_ENV === 'test' || v.JWT_ACCESS_SECRET, {
    path: ['JWT_ACCESS_SECRET'],
    message: 'is required (32+ random characters)',
  })
  // Production must be fully configured: no local-disk uploads (hosts wipe them), no http origins.
  .superRefine((v, ctx) => {
    const recovery = [v.RESEND_API_KEY, v.PASSWORD_RESET_FROM, v.PASSWORD_RESET_FRONTEND_URL]
    if (recovery.some(Boolean)) {
      if (!recovery.every(Boolean)) {
        ctx.addIssue({ code: 'custom', path: ['PASSWORD_RESET_FRONTEND_URL'], message: 'Set RESEND_API_KEY, PASSWORD_RESET_FROM, and PASSWORD_RESET_FRONTEND_URL together.' })
      }
      if (URL.canParse(v.PASSWORD_RESET_FRONTEND_URL)) {
        const site = new URL(v.PASSWORD_RESET_FRONTEND_URL)
        const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(site.hostname)
        const allowed = v.CORS_ORIGINS.split(',').map((origin) => origin.trim()).includes(site.origin)
        if (!allowed || site.username || site.password ||
            (site.protocol !== 'https:' && !(site.protocol === 'http:' && loopback && v.NODE_ENV !== 'production'))) {
          ctx.addIssue({ code: 'custom', path: ['PASSWORD_RESET_FRONTEND_URL'], message: 'Use a trusted CORS origin with HTTPS (local HTTP is allowed in development).' })
        }
      }
    }
    if (v.NODE_ENV !== 'production') return
    const need = (ok, path, message) =>
      ok || ctx.addIssue({ code: 'custom', path: [path], message })
    need(v.MONGODB_URI, 'MONGODB_URI', 'is required in production')
    need(v.SUPABASE_URL, 'SUPABASE_URL', 'is required in production (file storage and search)')
    need(v.SUPABASE_SERVICE_ROLE_KEY, 'SUPABASE_SERVICE_ROLE_KEY', 'is required in production')
    need(v.ENCRYPTION_MASTER_KEY, 'ENCRYPTION_MASTER_KEY', 'is required in production (32-byte base64/hex)')
    const origins = v.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    need(
      origins.length > 0 && origins.every((o) => o.startsWith('https://') && !o.includes('*')),
      'CORS_ORIGINS',
      'must list https:// origins only, with no wildcard',
    )
  })

/** Parses and freezes configuration. Throws one readable error listing every problem. */
export function loadConfig(source = process.env) {
  const parsed = schema.safeParse(source)
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`)
  }
  const env = parsed.data
  return Object.freeze({
    env: env.NODE_ENV,
    isProd: env.NODE_ENV === 'production',
    isTest: env.NODE_ENV === 'test',
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    passwordReset: env.RESEND_API_KEY ? Object.freeze({
      apiKey: env.RESEND_API_KEY, from: env.PASSWORD_RESET_FROM, frontendUrl: env.PASSWORD_RESET_FRONTEND_URL,
    }) : null,
    corsOrigins: env.CORS_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    mongoUri: env.MONGODB_URI,
    geminiApiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_MODEL,
    gemini: {
      extraction: {
        apiKey: env.GEMINI_EXTRACTION_API_KEY,
        model: env.GEMINI_EXTRACTION_MODEL,
      },
      chat: { apiKey: env.GEMINI_CHAT_API_KEY, model: env.GEMINI_CHAT_MODEL },
      embedding: { apiKey: env.GEMINI_EMBEDDING_API_KEY, model: env.GEMINI_EMBEDDING_MODEL },
      agent: { apiKey: env.GEMINI_AGENT_API_KEY, model: env.GEMINI_CHAT_MODEL },
    },
    groq: { apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL },
    chatProvider: env.AI_CHAT_PROVIDER,
    medicine: { externalLookup: env.MEDICINE_EXTERNAL_LOOKUP },
    ocr: Object.freeze({
      vision: Object.freeze({
        enabled: env.GOOGLE_VISION_ENABLED,
        project: env.GOOGLE_CLOUD_PROJECT,
        credentials: env.GOOGLE_VISION_CREDENTIALS_JSON,
        credentialsFile: env.GOOGLE_APPLICATION_CREDENTIALS,
        timeoutMs: 30_000,
      }),
      maxAttempts: env.OCR_MAX_ATTEMPTS,
      maxRegionPasses: env.OCR_MAX_REGION_PASSES,
      maxPages: env.OCR_MAX_PDF_PAGES,
      timeoutMs: env.OCR_TIMEOUT_MS,
      concurrency: env.OCR_MAX_CONCURRENT_JOBS,
      backoffMs: env.NODE_ENV === 'test' ? 0 : 5000,
      dictionaryPath: env.MEDICINE_DICTIONARY_PATH,
    }),
    uploadDir: env.UPLOAD_DIR,
    encryption: Object.freeze({
      masterKey: env.ENCRYPTION_MASTER_KEY,
      keyId: env.ENCRYPTION_KEY_ID,
      previousKeysJson: env.ENCRYPTION_PREVIOUS_KEYS,
    }),
    supabase: {
      url: env.SUPABASE_URL,
      serviceKey: env.SUPABASE_SERVICE_ROLE_KEY,
      bucket: env.SUPABASE_BUCKET,
    },
    maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
    auth: Object.freeze({
      accessSecret: env.JWT_ACCESS_SECRET ?? 'test-only-secret-test-only-secret-0000',
      accessTtlSeconds: env.ACCESS_TOKEN_MINUTES * 60,
      refreshTtlSeconds: env.REFRESH_TOKEN_DAYS * 86400,
      bcryptCost: env.BCRYPT_COST ?? (env.NODE_ENV === 'test' ? 4 : 12),
      // The frontend and API are on different sites in production, so the refresh cookie must be
      // SameSite=None; Secure there. Locally (same site, http) Lax is correct.
      cookieSecure: env.NODE_ENV === 'production',
      cookieSameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    }),
  })
}
