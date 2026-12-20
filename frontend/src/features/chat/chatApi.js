import { baseApi } from '@/app/store/baseApi'

export const chatApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    askAssistant: build.mutation({
      query: ({ question, intent, history, language }) => ({
        url: '/chat/ask',
        method: 'POST',
        body: { question, intent, history, language },
      }),
    }),
    explainDocument: build.mutation({
      query: (documentId) => ({ url: '/chat/explain', method: 'POST', body: { documentId } }),
    }),
  }),
})

export const { useAskAssistantMutation, useExplainDocumentMutation } = chatApi
