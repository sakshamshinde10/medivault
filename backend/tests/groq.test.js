import { describe, expect, it } from 'vitest'
import { createGroqProvider } from '../src/ai/providers/groq.js'

const reply =
  (content, status = 200) =>
  async () => ({
    ok: status < 400,
    status,
    json: async () => ({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
  })

describe('groq provider', () => {
  it('returns parsed JSON and tracks token usage without storing content', async () => {
    const g = createGroqProvider({ apiKey: 'k', model: 'm', fetchImpl: reply('{"found":true}') })
    expect(await g.answer({ system: 's', prompt: 'p' })).toEqual({ found: true })
    expect(g.usage().chat).toMatchObject({ calls: 1, promptTokens: 10, outputTokens: 5 })
  })

  it('maps a rejected key and invalid output to recoverable codes', async () => {
    const bad = createGroqProvider({ apiKey: 'k', model: 'm', fetchImpl: reply('{}', 401) })
    await expect(bad.answer({ system: 's', prompt: 'p' })).rejects.toMatchObject({
      code: 'AI_UNAVAILABLE',
    })
    const junk = createGroqProvider({ apiKey: 'k', model: 'm', fetchImpl: reply('not json') })
    await expect(junk.answer({ system: 's', prompt: 'p' })).rejects.toMatchObject({
      code: 'INVALID_OUTPUT',
    })
  })
})
