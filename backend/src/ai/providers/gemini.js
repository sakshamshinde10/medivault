import { GoogleGenAI } from '@google/genai'
import { ProcessingError } from '../../lib/processingError.js'
import { EXPLAIN_SYSTEM_PROMPT } from '../explain/style.js'
import { SYSTEM_PROMPT, USER_PROMPT } from '../extraction/prompt.js'
import { modelOutputJsonSchema, modelOutputSchema } from '../extraction/schema.js'

const TIMEOUT_MS = 90_000
const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-001'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const statusOf = (err) => Number(err?.status ?? err?.code ?? err?.error?.code) || 0

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new ProcessingError('AI_ERROR', 'timeout')), ms),
    ),
  ])

/** Gemini document reader. Sends the file itself (PDF or image), so scans and photos work. */
export function createGeminiProvider({ apiKey, model, tasks = {} }) {
  // Each task (extraction, chat, embedding) may use its own credential and model. Unset ones fall
  // back to the shared key and model. Separate keys are configuration, not extra quota.
  const clients = new Map()
  const clientFor = (task) => {
    const key = tasks[task]?.apiKey || apiKey
    if (!clients.has(key)) clients.set(key, new GoogleGenAI({ apiKey: key }))
    return clients.get(key)
  }
  const modelFor = (task) => tasks[task]?.model || model
  const ai = clientFor('extraction')
  const embeddingModel = tasks.embedding?.model || DEFAULT_EMBEDDING_MODEL

  // Usage monitoring: counts and token totals per task, never prompt or response text.
  const stats = {}
  const track = (task, response, failed = false) => {
    const s = (stats[task] ??= { calls: 0, errors: 0, promptTokens: 0, outputTokens: 0 })
    s.calls++
    if (failed) s.errors++
    s.promptTokens += response?.usageMetadata?.promptTokenCount ?? 0
    s.outputTokens += response?.usageMetadata?.candidatesTokenCount ?? 0
  }
  /** Retries rate limits and server errors with exponential backoff; the last failure is rethrown. */
  const guarded = async (task, run, ms) => {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await withTimeout(run(), ms)
        track(task, response)
        return response
      } catch (err) {
        const status = statusOf(err)
        if ([429, 500, 502, 503, 504].includes(status) && attempt < 2) {
          await sleep(800 * 2 ** attempt)
          continue
        }
        track(task, null, true)
        throw err
      }
    }
  }

  const call = (parts, useSchema) =>
    ai.models.generateContent({
      model: modelFor('extraction'),
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0,
        responseMimeType: 'application/json',
        ...(useSchema ? { responseJsonSchema: modelOutputJsonSchema } : {}),
      },
    })

  async function generate(parts) {
    let useSchema = true
    for (let attempt = 0; ; attempt++) {
      try {
        return (await withTimeout(call(parts, useSchema), TIMEOUT_MS)).text
      } catch (err) {
        const status = statusOf(err)
        if (status === 400 && useSchema) {
          useSchema = false // this model rejects the schema: rely on the prompt and our validation
          continue
        }
        if ([401, 403].includes(status)) throw new ProcessingError('AI_UNAVAILABLE', 'key rejected')
        if ([429, 500, 502, 503, 504].includes(status) && attempt < 2) {
          await sleep(1500 * (attempt + 1) ** 2)
          continue
        }
        if (err instanceof ProcessingError) throw err
        throw new ProcessingError('AI_ERROR', `gemini ${status || 'error'}`)
      }
    }
  }

  return {
    name: 'gemini',
    model,
    /** Per-task call, error and token counts since start (no content). */
    usage: () => structuredClone(stats),
    /** Writes a plain-language explanation. Returns the paragraph, or throws. */
    async write({ prompt }) {
      const response = await guarded(
        'chat',
        () =>
          clientFor('chat').models.generateContent({
            model: modelFor('chat'),
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction: EXPLAIN_SYSTEM_PROMPT,
              temperature: 0.3,
              maxOutputTokens: 700,
              responseMimeType: 'application/json',
            },
          }),
        30_000,
      )
      return JSON.parse(response.text ?? '{}').explanation
    },
    /** Answers from supplied excerpts. Returns the parsed JSON object. */
    async answer({ system, prompt }) {
      const response = await guarded(
        'chat',
        () =>
          clientFor('chat').models.generateContent({
            model: modelFor('chat'),
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            config: {
              systemInstruction: system,
              temperature: 0.2,
              maxOutputTokens: 800,
              responseMimeType: 'application/json',
            },
          }),
        30_000,
      )
      return JSON.parse(response.text ?? '{}')
    },
    /** Embeddings for search. taskType: RETRIEVAL_DOCUMENT or RETRIEVAL_QUERY. 768 numbers each. */
    async embed(texts, taskType = 'RETRIEVAL_DOCUMENT') {
      const out = []
      for (let i = 0; i < texts.length; i += 50) {
        const r = await guarded(
          'embedding',
          () =>
            clientFor('embedding').models.embedContent({
              model: embeddingModel,
              contents: texts.slice(i, i + 50),
              config: { outputDimensionality: 768, taskType },
            }),
          30_000,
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
        const text = await generate(parts)
        try {
          const parsed = modelOutputSchema.safeParse(JSON.parse(text ?? ''))
          if (parsed.success) return parsed.data
        } catch {
          /* fall through to retry */
        }
      }
      throw new ProcessingError('INVALID_OUTPUT')
    },
  }
}

/** Used when no API key is configured: processing fails with a clear, recoverable code. */
export const createUnavailableProvider = () => ({
  name: 'none',
  model: null,
  async extract() {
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
