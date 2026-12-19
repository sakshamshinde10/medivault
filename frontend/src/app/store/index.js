import { configureStore } from '@reduxjs/toolkit'
import authReducer, { loadPersistedAuth, persistAuth } from '@/features/auth/authSlice'
import uploadQueueReducer from '@/features/documents/uploadQueueSlice'
import chatReducer from '@/features/chat/chatSlice'
import shareDraftReducer from '@/features/sharing/shareDraftSlice'
import uiReducer, { loadLanguage } from './uiSlice'
import { baseApi } from './baseApi'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer,
    uploadQueue: uploadQueueReducer,
    chat: chatReducer,
    shareDraft: shareDraftReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  preloadedState: {
    auth: loadPersistedAuth(),
    ui: {
      language: loadLanguage(),
      sidebarOpen: false,
      dialogs: {},
      toasts: [],
    },
  },
  middleware: (getDefault) => getDefault().concat(baseApi.middleware),
})

// Persist the mock session so a refresh keeps the user signed in; sign-out clears it.
let lastAuth = store.getState().auth
store.subscribe(() => {
  const { auth } = store.getState()
  if (auth !== lastAuth) {
    lastAuth = auth
    persistAuth(auth)
  }
})
