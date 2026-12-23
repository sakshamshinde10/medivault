import { ProcessingError } from '../../lib/processingError.js'
import { EXPLAIN_SYSTEM_PROMPT } from '../explain/style.js'

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions'
const RETRYABLE = [429, 500, 502, 503, 504]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Optional Groq text provider for the fast text tasks (answers and explanations). It cannot read
 * documents or make embeddings, so it never replaces Gemini for those. It is only used when
 * AI_CHAT_PROVIDER=groq, never as a silent fallback, because switching models changes output.
 */
export function createGroqProvider({
  apiKey,
  model,
  fetchImpl = fetch,
  timeoutMs = 30_000,
  logger,
}) {
  const usage = { calls: 0, errors: 0, promptTokens: 0, outputTokens: 0, totalLatencyMs: 0 }

  async function chat({ system, prompt, temperature, maxTokens, task = 'chat' }) {
    const started = Date.now()
    for (let attempt = 0; ; attempt++) {
      let res
      try {
        res = await fetchImpl(ENDPOINT, {
          method: 'POST',
          signal: AbortSignal.timeout(timeoutMs),
          headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: prompt },
            ],
          }),
        })
      } catch {
        const latencyMs = Date.now() - started
        usage.errors++
        usage.totalLatencyMs += latencyMs
        logger?.warn({ aiTask: task, provider: 'groq', model, latencyMs, code: 'AI_ERROR' }, 'ai call failed')
        throw new ProcessingError('AI_ERROR', 'groq timeout')
      }
      if (RETRYABLE.includes(res.status) && attempt < 2) {
        await sleep(800 * 2 ** attempt)
        continue
      }
      if ([401, 403].includes(res.status)) {
        const latencyMs = Date.now() - started
        usage.errors++
        usage.totalLatencyMs += latencyMs
        logger?.warn({ aiTask: task, provider: 'groq', model, latencyMs, status: res.status }, 'ai call failed')
        throw new ProcessingError('AI_UNAVAILABLE', 'key rejected')
      }
      if (!res.ok) {
        const latencyMs = Date.now() - started
        usage.errors++
        usage.totalLatencyMs += latencyMs
        logger?.warn({ aiTask: task, provider: 'groq', model, latencyMs, status: res.status }, 'ai call failed')
        throw new ProcessingError('AI_ERROR', `groq ${res.status}`)
      }
      const json = await res.json()
      const latencyMs = Date.now() - started
      const promptTokens = json.usage?.prompt_tokens ?? 0
      const outputTokens = json.usage?.completion_tokens ?? 0
      usage.calls++
      usage.promptTokens += promptTokens
      usage.outputTokens += outputTokens
      usage.totalLatencyMs += latencyMs
      logger?.info({ aiTask: task, provider: 'groq', model, latencyMs, promptTokens, outputTokens }, 'ai call completed')
      try {
        return JSON.parse(json.choices?.[0]?.message?.content ?? '{}')
      } catch {
        throw new ProcessingError('INVALID_OUTPUT')
      }
    }
  }

  return {
    name: 'groq',
    model,
    usage: () => ({ chat: { ...usage } }),
    understand: ({ system, prompt }) =>
      chat({ system, prompt, temperature: 0, maxTokens: 350, task: 'understand' }),
    async write({ prompt }) {
      const out = await chat({
        system: EXPLAIN_SYSTEM_PROMPT,
        prompt,
        temperature: 0.3,
        maxTokens: 700,
        task: 'explain',
      })
      return out.explanation
    },
    answer: ({ system, prompt, maxTokens = 1000 }) =>
      chat({ system, prompt, temperature: 0.2, maxTokens, task: 'chat' }),
  }
}
