import { combineReducers, configureStore } from '@reduxjs/toolkit'
import { setupListeners } from '@reduxjs/toolkit/query'
import authReducer, { loadPersistedAuth, persistAuth, signedOut } from '@/features/auth/authSlice'
import { listenForLogout } from '@/features/auth/logoutSignal'
import uploadQueueReducer from '@/features/documents/uploadQueueSlice'
import viewingReducer, { loadViewing, persistViewing } from '@/features/viewing/viewingSlice'
import chatReducer from '@/features/chat/chatSlice'
import shareDraftReducer from '@/features/sharing/shareDraftSlice'
import uiReducer, { loadLanguage } from './uiSlice'
import { baseApi } from './baseApi'

const reduce = combineReducers({
  auth: authReducer,
  ui: uiReducer,
  uploadQueue: uploadQueueReducer,
  chat: chatReducer,
  shareDraft: shareDraftReducer,
  viewing: viewingReducer,
  [baseApi.reducerPath]: baseApi.reducer,
})

export const store = configureStore({
  reducer(state, action) {
    if (state && signedOut.match(action)) {
      state = {
        ...state,
        chat: undefined,
        uploadQueue: undefined,
        shareDraft: undefined,
        ui: { ...uiReducer(undefined, action), language: state.ui.language },
      }
    }
    return reduce(state, action)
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
  devTools: import.meta.env.DEV,
})

// Persist credentials on change and drop cached responses when either session ends.
let lastAuth = store.getState().auth
let lastViewing = store.getState().viewing
store.subscribe(() => {
  const { auth, viewing } = store.getState()
  const signedOutHere = Boolean(lastAuth.token) && !auth.token
  const viewingEndedHere = Boolean(lastViewing.token) && !viewing.token
  if (auth !== lastAuth) {
    lastAuth = auth
    persistAuth(auth)
  }
  if (viewing !== lastViewing) {
    lastViewing = viewing
    persistViewing(viewing)
  }
  if (signedOutHere || viewingEndedHere) {
    for (const query of store.dispatch(baseApi.util.getRunningQueriesThunk())) query.abort()
    store.dispatch(baseApi.util.resetApiState())
  }
})

if (typeof window !== 'undefined') {
  const stopApiListeners = setupListeners(store.dispatch)
  const stopListening = listenForLogout(() => store.dispatch(signedOut()))
  import.meta.hot?.dispose(() => { stopListening(); stopApiListeners() })
}
