import { createGeminiProvider, createUnavailableProvider } from './gemini.js'
import { createGroqProvider } from './groq.js'

/**
 * Centralized AI provider factory for MediVault.
 * Maps every AI task to its dedicated API key & model with explicit fallback hierarchy:
 *   1. Task-specific Gemini API key & model (extraction, chat, embedding, agent)
 *   2. Default GEMINI_API_KEY & GEMINI_MODEL
 *   3. Optional Groq provider for text tasks when AI_CHAT_PROVIDER=groq
 *   4. Graceful AI_UNAVAILABLE error if no provider is configured
 *
 * Embedding dimensions/model are never silently swapped during fallback so pgvector stays compatible.
 */
export function createAiProviders(config, { logger, override } = {}) {
  const hasAnyGeminiKey = Boolean(
    config.geminiApiKey ||
      config.gemini?.extraction?.apiKey ||
      config.gemini?.chat?.apiKey ||
      config.gemini?.embedding?.apiKey ||
      config.gemini?.agent?.apiKey,
  )

  const extractor =
    override ??
    (hasAnyGeminiKey
      ? createGeminiProvider({
          apiKey: config.geminiApiKey,
          model: config.geminiModel,
          tasks: config.gemini,
          logger,
        })
      : createUnavailableProvider())

  const useGroqForChat =
    !override && config.chatProvider === 'groq' && Boolean(config.groq?.apiKey && config.groq?.model)

  const textProvider = useGroqForChat
    ? {
        ...extractor,
        ...createGroqProvider({ ...config.groq, logger }),
        embed: extractor.embed,
        extract: extractor.extract,
        usage: () => ({
          ...extractor.usage?.(),
          groqChatConfigured: true,
        }),
      }
    : extractor

  return {
    extractor,
    textProvider,
    usage: () => textProvider.usage?.() ?? {},
  }
}
