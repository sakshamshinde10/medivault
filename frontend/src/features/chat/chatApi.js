import { baseApi } from '@/app/store/baseApi'

export const chatApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    askAssistant: build.mutation({
      query: ({ question, history, language }) => ({
        url: '/chat/ask',
        method: 'POST',
        body: { question, history, language },
      }),
    }),
    explainDocument: build.mutation({
      query: (body) => ({ url: '/chat/explain', method: 'POST', body, timeout: 60_000 }),
    }),
  }),
})

export const { useAskAssistantMutation, useExplainDocumentMutation } = chatApi
