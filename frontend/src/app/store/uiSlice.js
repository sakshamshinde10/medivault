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
  accessibility: [],
  preferencesLoaded: false,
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
    accessibilitySet(state, { payload }) {
      state.accessibility = Array.isArray(payload) ? [...new Set(payload)] : []
      state.preferencesLoaded = true
    },
    accessibilityToggled(state, { payload }) {
      if (state.accessibility.includes(payload)) {
        state.accessibility = state.accessibility.filter((item) => item !== payload)
      } else {
        state.accessibility = [...state.accessibility, payload]
      }
    },
    preferencesReset(state) {
      state.accessibility = []
      state.preferencesLoaded = false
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
  accessibilitySet,
  accessibilityToggled,
  preferencesReset,
  sidebarToggled,
  sidebarClosed,
  dialogOpened,
  dialogClosed,
  toastAdded,
  toastDismissed,
} = uiSlice.actions
export default uiSlice.reducer

export const selectLanguage = (state) => state.ui.language
export const selectAccessibility = (state) => state.ui.accessibility ?? []
export const selectHasAccessibility = (key) => (state) =>
  (state.ui.accessibility ?? []).includes(key)
export const selectPreferencesLoaded = (state) => Boolean(state.ui.preferencesLoaded)
export const selectSidebarOpen = (state) => state.ui.sidebarOpen
export const selectToasts = (state) => state.ui.toasts
export const selectDialogOpen = (id) => (state) => Boolean(state.ui.dialogs[id])
