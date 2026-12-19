import { createSlice } from '@reduxjs/toolkit'

/**
 * Client-side upload queue. Each item moves:
 *   queued -> uploading -> processing -> needs_review | failed
 * `progress` is 0-100 for the upload; `documentId` is set once the server accepts the file.
 */
const uploadQueueSlice = createSlice({
  name: 'uploadQueue',
  initialState: { items: [] },
  reducers: {
    fileQueued: {
      reducer(state, { payload }) {
        state.items.push(payload)
      },
      prepare({ id, name, size, mimeType }) {
        return {
          payload: {
            id,
            name,
            size,
            mimeType,
            status: 'queued',
            progress: 0,
            error: null,
            documentId: null,
          },
        }
      },
    },
    uploadProgressed(state, { payload: { id, progress } }) {
      const item = state.items.find((i) => i.id === id)
      if (item) {
        item.status = 'uploading'
        item.progress = progress
      }
    },
    uploadAccepted(state, { payload: { id, documentId } }) {
      const item = state.items.find((i) => i.id === id)
      if (item) {
        item.status = 'processing'
        item.progress = 100
        item.documentId = documentId
      }
    },
    uploadStatusChanged(state, { payload: { id, status, error = null } }) {
      const item = state.items.find((i) => i.id === id)
      if (item) {
        item.status = status
        item.error = error
      }
    },
    fileRemoved(state, { payload }) {
      state.items = state.items.filter((i) => i.id !== payload)
    },
    queueCleared(state) {
      state.items = state.items.filter((i) => i.status === 'uploading' || i.status === 'processing')
    },
  },
})

export const {
  fileQueued,
  uploadProgressed,
  uploadAccepted,
  uploadStatusChanged,
  fileRemoved,
  queueCleared,
} = uploadQueueSlice.actions
export default uploadQueueSlice.reducer

export const selectUploadItems = (state) => state.uploadQueue.items
