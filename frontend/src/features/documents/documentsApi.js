import { baseApi } from '@/app/store/baseApi'

const LIST = { type: 'Document', id: 'LIST' }

export const documentsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getDocuments: build.query({
      query: (arg) => ({
        url: '/documents',
        params: typeof arg === 'object' ? arg : arg && arg !== 'all' ? { type: arg } : undefined,
      }),
      providesTags: (result = []) => [LIST, ...result.map((d) => ({ type: 'Document', id: d.id }))],
    }),

    getDocument: build.query({
      query: (documentId) => `/documents/${documentId}`,
      providesTags: (_result, _error, documentId) => [{ type: 'Document', id: documentId }],
    }),

    uploadDocument: build.mutation({
      query: (body) => ({ url: '/documents', method: 'POST', body }),
      invalidatesTags: [LIST],
    }),

    // Try reading a document again after it failed.
    retryDocument: build.mutation({
      query: (documentId) => ({ url: `/documents/${documentId}/retry`, method: 'POST' }),
      async onQueryStarted(documentId, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled
          dispatch(documentsApi.util.updateQueryData('getDocument', documentId, () => data))
          dispatch(documentsApi.util.invalidateTags([LIST]))
        } catch {
          // The caller shows the error.
        }
      },
    }),

    // Confirm, edit, reject or reset one extracted field. Optimistic, so review feels instant.
    updateField: build.mutation({
      query: ({ documentId, fieldId, ...body }) => ({
        url: `/documents/${documentId}/fields/${fieldId}`,
        method: 'PATCH',
        body,
      }),
      async onQueryStarted({ documentId, fieldId, action, value }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          documentsApi.util.updateQueryData('getDocument', documentId, (doc) => {
            const field = doc.fields.find((f) => f.id === fieldId)
            if (!field) return
            if (action === 'confirm') field.state = 'confirmed'
            if (action === 'reject') field.state = 'rejected'
            if (action === 'reset')
              Object.assign(field, { state: 'extracted', value: field.original })
            if (action === 'edit') Object.assign(field, { state: 'edited', value: value.trim() })
          }),
        )
        try {
          const { data } = await queryFulfilled
          dispatch(documentsApi.util.updateQueryData('getDocument', documentId, () => data))
          dispatch(documentsApi.util.invalidateTags([LIST]))
        } catch {
          patch.undo()
        }
      },
    }),

    // One tap: confirms every value MedPass found. Optimistic, with rollback if it fails.
    confirmDocument: build.mutation({
      query: (documentId) => ({ url: `/documents/${documentId}/confirm`, method: 'POST' }),
      async onQueryStarted(documentId, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          documentsApi.util.updateQueryData('getDocument', documentId, (doc) => {
            for (const f of doc.fields) {
              if (f.state === 'extracted' && f.value !== null) f.state = 'confirmed'
            }
          }),
        )
        try {
          const { data } = await queryFulfilled
          dispatch(documentsApi.util.updateQueryData('getDocument', documentId, () => data))
          // Passport, timeline, labs and dashboard are all derived from the documents.
          dispatch(documentsApi.util.invalidateTags([LIST, 'Flag', 'Timeline', 'LabTrend']))
        } catch {
          patch.undo()
        }
      },
    }),

    // Soft-deletes a patient-uploaded document and purges its embeddings and storage file.
    deleteDocument: build.mutation({
      query: (documentId) => ({ url: `/documents/${documentId}`, method: 'DELETE' }),
      invalidatesTags: [LIST, 'Timeline', 'Flag', 'LabTrend', 'Dashboard', 'Record'],
    }),
  }),
})

export const {
  useGetDocumentsQuery,
  useGetDocumentQuery,
  useUploadDocumentMutation,
  useRetryDocumentMutation,
  useUpdateFieldMutation,
  useConfirmDocumentMutation,
  useDeleteDocumentMutation,
} = documentsApi
