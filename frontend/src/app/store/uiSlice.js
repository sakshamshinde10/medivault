import { createSlice, nanoid } from '@reduxjs/toolkit'
import { DEFAULT_LANGUAGE, LANGUAGES, STORAGE_KEYS } from '@/lib/constants'

export const loadLanguage = () => {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.language)
    return LANGUAGES.some((l) => l.code === saved) ? saved : DEFAULT_LANGUAGE
  } catch {
    return DEFAULT_LANGUAGE
  }
}

const initialState = {
  language: DEFAULT_LANGUAGE,
  sidebarOpen: false,
  // Open dialog ids, e.g. 'qr', 'confirm-revoke'. Dialog payloads live with the feature.
  dialogs: {},
  toasts: [],
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    languageChanged(state, { payload }) {
      state.language = payload
    },
    sidebarToggled(state) {
      state.sidebarOpen = !state.sidebarOpen
    },
    sidebarClosed(state) {
      state.sidebarOpen = false
    },
    dialogOpened(state, { payload }) {
      state.dialogs[payload] = true
    },
    dialogClosed(state, { payload }) {
      delete state.dialogs[payload]
    },
    toastAdded: {
      reducer(state, { payload }) {
        state.toasts.push(payload)
      },
      // tone: 'success' | 'error' | 'info'
      prepare({ title, description, tone = 'info' }) {
        return { payload: { id: nanoid(), title, description, tone } }
      },
    },
    toastDismissed(state, { payload }) {
      state.toasts = state.toasts.filter((t) => t.id !== payload)
    },
  },
})

export const {
  languageChanged,
  sidebarToggled,
  sidebarClosed,
  dialogOpened,
  dialogClosed,
  toastAdded,
  toastDismissed,
} = uiSlice.actions
export default uiSlice.reducer

export const selectLanguage = (state) => state.ui.language
export const selectSidebarOpen = (state) => state.ui.sidebarOpen
export const selectToasts = (state) => state.ui.toasts
export const selectDialogOpen = (id) => (state) => Boolean(state.ui.dialogs[id])
