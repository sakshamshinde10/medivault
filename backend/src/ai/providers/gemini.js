import { ProcessingError } from '../../lib/processingError.js'
import { EXPLAIN_SYSTEM_PROMPT } from '../explain/style.js'
import { SYSTEM_PROMPT, USER_PROMPT } from '../extraction/prompt.js'
import { modelOutputJsonSchema, modelOutputSchema } from '../extraction/schema.js'

const TIMEOUT_MS = 90_000
const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-001'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const statusOf = (err) => Number(err?.status ?? err?.code ?? err?.error?.code) || 0

const withTimeout = (promise, ms) => {
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ProcessingError('AI_ERROR', 'timeout')), ms)
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}

/** Parses JSON returned by a model, stripping accidental markdown fences if present. */
function parseJsonText(text) {
  const cleaned = String(text ?? '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  return JSON.parse(cleaned || '{}')
}

/** Gemini provider supporting extraction, question understanding, answers, explanations and embeddings. */
export function createGeminiProvider({ apiKey, model, tasks = {}, logger }) {
  // Reuse one client per distinct API key so matching task configs share the same instance.
  const clients = new Map()
  const keyFor = (task) => tasks[task]?.apiKey || (task === 'agent' ? tasks.chat?.apiKey : null) || apiKey
  const keySourceFor = (task) =>
    tasks[task]?.apiKey ? 'dedicated' : task === 'agent' && tasks.chat?.apiKey ? 'chat' : 'default'
  const clientFor = (task) => {
    const key = keyFor(task)
    if (!key) throw new ProcessingError('AI_UNAVAILABLE', `missing key for ${task}`)
    if (!clients.has(key)) {
      clients.set(key, import('@google/genai').then(({ GoogleGenAI }) => new GoogleGenAI({ apiKey: key })))
    }
    return clients.get(key)
  }
  const modelFor = (task) =>
    tasks[task]?.model || (task === 'embedding' ? DEFAULT_EMBEDDING_MODEL : model)

  // In-memory LRU cache for single query embeddings so repeated questions skip the API round-trip.
  const queryEmbedCache = new Map()
  const QUERY_EMBED_TTL_MS = 10 * 60_000
  const QUERY_EMBED_MAX = 128
  const getCachedQueryEmbed = (key) => {
    const hit = queryEmbedCache.get(key)
    if (!hit) return null
    if (Date.now() - hit.at > QUERY_EMBED_TTL_MS) {
      queryEmbedCache.delete(key)
      return null
    }
    return hit.vec
  }
  const setCachedQueryEmbed = (key, vec) => {
    if (queryEmbedCache.size >= QUERY_EMBED_MAX) {
      const oldest = queryEmbedCache.keys().next().value
      queryEmbedCache.delete(oldest)
    }
    queryEmbedCache.set(key, { vec, at: Date.now() })
  }

  // Usage monitoring: counts, latency and token totals per task. Never logs content or keys.
  const stats = {}
  const record = (task, selectedModel, latencyMs, response, err = null) => {
    const s = (stats[task] ??= {
      calls: 0,
      errors: 0,
      promptTokens: 0,
      outputTokens: 0,
      totalLatencyMs: 0,
    })
    s.calls++
    s.totalLatencyMs += latencyMs
    const promptTokens = response?.usageMetadata?.promptTokenCount ?? 0
    const outputTokens = response?.usageMetadata?.candidatesTokenCount ?? 0
    s.promptTokens += promptTokens
    s.outputTokens += outputTokens
    if (err) {
      s.errors++
      logger?.warn(
        {
          aiTask: task,
          provider: 'gemini',
          keySource: keySourceFor(task),
          model: selectedModel,
          latencyMs,
          status: statusOf(err) || undefined,
          code: err instanceof ProcessingError ? err.code : 'AI_ERROR',
        },
        'ai call failed',
      )
    } else {
      logger?.info(
        {
          aiTask: task,
          provider: 'gemini',
          keySource: keySourceFor(task),
          model: selectedModel,
          latencyMs,
          promptTokens,
          outputTokens,
        },
        'ai call completed',
      )
    }
  }

  /** Retries rate limits and server errors with exponential backoff; the last failure is rethrown. */
  const guarded = async (task, run, ms) => {
    const selectedModel = modelFor(task)
    const started = Date.now()
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await withTimeout(run(await clientFor(task), selectedModel), ms)
        record(task, selectedModel, Date.now() - started, response)
        return response
      } catch (err) {
        const status = statusOf(err)
        if ([401, 403].includes(status)) {
          const wrapped = new ProcessingError('AI_UNAVAILABLE', 'key rejected')
          record(task, selectedModel, Date.now() - started, null, wrapped)
          throw wrapped
        }
        if ([429, 500, 502, 503, 504].includes(status) && attempt < 2) {
          await sleep(300 * 2 ** attempt)
          continue
        }
        record(task, selectedModel, Date.now() - started, null, err)
        if (err instanceof ProcessingError) throw err
        throw new ProcessingError('AI_ERROR', `gemini ${status || 'error'}`)
      }
    }
  }

  const callExtraction = (client, selectedModel, parts, useSchema) =>
    client.models.generateContent({
      model: selectedModel,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0,
        responseMimeType: 'application/json',
        ...(useSchema ? { responseJsonSchema: modelOutputJsonSchema } : {}),
      },
    })

  async function generateExtraction(parts) {
    const selectedModel = modelFor('extraction')
    const client = await clientFor('extraction')
    const started = Date.now()
    let useSchema = true
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await withTimeout(
          callExtraction(client, selectedModel, parts, useSchema),
          TIMEOUT_MS,
        )
        record('extraction', selectedModel, Date.now() - started, response)
        return response.text
      } catch (err) {
        const status = statusOf(err)
        if (status === 400 && useSchema) {
          useSchema = false // model rejected schema: rely on prompt + server validation
          continue
        }
        if ([401, 403].includes(status)) {
          const wrapped = new ProcessingError('AI_UNAVAILABLE', 'key rejected')
          record('extraction', selectedModel, Date.now() - started, null, wrapped)
          throw wrapped
        }
        if ([429, 500, 502, 503, 504].includes(status) && attempt < 2) {
          await sleep(1500 * (attempt + 1) ** 2)
          continue
        }
        record('extraction', selectedModel, Date.now() - started, null, err)
        if (err instanceof ProcessingError) throw err
        throw new ProcessingError('AI_ERROR', `gemini ${status || 'error'}`)
      }
    }
  }

  return {
    name: 'gemini',
    model,
    /** Per-task call, error, latency and token counts since start (no content). */
    usage: () => structuredClone(stats),

    /** Reads page images with a caller-supplied prompt and schema. Returns the raw JSON text. */
    async readImages({ system, prompt, images, jsonSchema }) {
      const parts = [
        ...images.map((b) => ({
          inlineData: { mimeType: 'image/jpeg', data: b.toString('base64') },
        })),
        { text: prompt },
      ]
      let useSchema = true
      const call = (client, selectedModel) =>
        client.models.generateContent({
          model: selectedModel,
          contents: [{ role: 'user', parts }],
          config: {
            systemInstruction: system,
            temperature: 0,
            responseMimeType: 'application/json',
            ...(useSchema ? { responseJsonSchema: jsonSchema } : {}),
          },
        })
      try {
        return (await guarded('extraction', call, TIMEOUT_MS)).text
      } catch (err) {
        // Some models reject a response schema; the prompt and server validation still apply.
        if (!/gemini 400/.test(err.cause ?? err.detail ?? err.message)) throw err
        useSchema = false
        return (await guarded('extraction', call, TIMEOUT_MS)).text
      }
    },

    /** Classifies and plans retrieval for a patient's question. Returns parsed JSON object. */
    async understand({ system, prompt }) {
      const response = await guarded(
        'chat',
        (client, selectedModel) =>
          client.models.generateContent({
            model: selectedModel,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction: system,
              temperature: 0,
              maxOutputTokens: 350,
              responseMimeType: 'application/json',
            },
          }),
        20_000,
      )
      try {
        return parseJsonText(response.text)
      } catch {
        throw new ProcessingError('INVALID_OUTPUT')
      }
    },

    /** Writes a plain-language explanation. Returns the paragraph, or throws. */
    async write({ prompt }) {
      const response = await guarded(
        'chat',
        (client, selectedModel) =>
          client.models.generateContent({
            model: selectedModel,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction: EXPLAIN_SYSTEM_PROMPT,
              temperature: 0.3,
              maxOutputTokens: 500,
              responseMimeType: 'application/json',
            },
          }),
        20_000,
      )
      try {
        return parseJsonText(response.text).explanation
      } catch {
        throw new ProcessingError('INVALID_OUTPUT')
      }
    },

    /** Generates a contextual, evidence-grounded assistant answer. Returns parsed JSON object. */
    async answer({ system, prompt, maxTokens = 600 }) {
      const response = await guarded(
        'chat',
        (client, selectedModel) =>
          client.models.generateContent({
            model: selectedModel,
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction: system,
              temperature: 0.2,
              maxOutputTokens: maxTokens,
              responseMimeType: 'application/json',
            },
          }),
        maxTokens > 600 ? 30_000 : 15_000,
      )
      try {
        return parseJsonText(response.text)
      } catch {
        throw new ProcessingError('INVALID_OUTPUT')
      }
    },

    /** Embeddings for search. taskType: RETRIEVAL_DOCUMENT or RETRIEVAL_QUERY. 768 numbers each. */
    async embed(texts, taskType = 'RETRIEVAL_DOCUMENT') {
      if (taskType === 'RETRIEVAL_QUERY' && texts.length === 1) {
        const cacheKey = `${modelFor('embedding')}:${String(texts[0]).trim().toLowerCase()}`
        const cached = getCachedQueryEmbed(cacheKey)
        if (cached) return [cached]
        const r = await guarded(
          'embedding',
          (client, selectedModel) =>
            client.models.embedContent({
              model: selectedModel,
              contents: texts,
              config: { outputDimensionality: 768, taskType },
            }),
          15_000,
        )
        const vec = r.embeddings[0].values
        setCachedQueryEmbed(cacheKey, vec)
        return [vec]
      }
      const out = []
      for (let i = 0; i < texts.length; i += 50) {
        const r = await guarded(
          'embedding',
          (client, selectedModel) =>
            client.models.embedContent({
              model: selectedModel,
              contents: texts.slice(i, i + 50),
              config: { outputDimensionality: 768, taskType },
            }),
          20_000,
        )
        out.push(...r.embeddings.map((e) => e.values))
      }
      return out
    },

    async extract({ buffer, mimeType }) {
      const parts = [
        { inlineData: { mimeType, data: buffer.toString('base64') } },
        { text: USER_PROMPT },
      ]
      // One repair attempt when the model returns something that does not fit the schema.
      for (let attempt = 0; attempt < 2; attempt++) {
        const text = await generateExtraction(parts)
        try {
          const parsed = modelOutputSchema.safeParse(parseJsonText(text))
          if (parsed.success) return parsed.data
        } catch {
          /* fall through to retry */
        }
      }
      throw new ProcessingError('INVALID_OUTPUT')
    },
  }
}

/** Used when no API key is configured: operations fail with a clear, recoverable code. */
export const createUnavailableProvider = () => ({
  name: 'none',
  model: null,
  usage: () => ({}),
  async extract() {
    throw new ProcessingError('AI_UNAVAILABLE', 'GEMINI_API_KEY is not set')
  },
  async understand() {
    throw new ProcessingError('AI_UNAVAILABLE', 'GEMINI_API_KEY is not set')
  },
  async write() {
    throw new ProcessingError('AI_UNAVAILABLE', 'GEMINI_API_KEY is not set')
  },
  async answer() {
    throw new ProcessingError('AI_UNAVAILABLE', 'GEMINI_API_KEY is not set')
  },
  async embed() {
    throw new ProcessingError('AI_UNAVAILABLE', 'GEMINI_API_KEY is not set')
  },
})
