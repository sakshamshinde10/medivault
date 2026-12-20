import { configureStore } from '@reduxjs/toolkit'
import authReducer, { loadPersistedAuth, persistAuth } from '@/features/auth/authSlice'
import uploadQueueReducer from '@/features/documents/uploadQueueSlice'
import viewingReducer, { loadViewing, persistViewing } from '@/features/viewing/viewingSlice'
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
    viewing: viewingReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  preloadedState: {
    auth: loadPersistedAuth(),
    viewing: loadViewing(),
    ui: {
      language: loadLanguage(),
      accessibility: [],
      preferencesLoaded: false,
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

// When a viewing session ends, for any reason, nothing the doctor saw may linger: persist the
// cleared credential and drop every cached API response so no patient data stays in memory.
let lastViewing = store.getState().viewing
store.subscribe(() => {
  const { viewing } = store.getState()
  if (viewing === lastViewing) return
  const hadSession = Boolean(lastViewing.token)
  lastViewing = viewing
  persistViewing(viewing)
  if (hadSession && !viewing.token) store.dispatch(baseApi.util.resetApiState())
})
