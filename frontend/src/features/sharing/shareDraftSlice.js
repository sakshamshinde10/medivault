import { createSlice } from '@reduxjs/toolkit'

// expiry preset: '1h' | '24h' | '7d' | 'custom'
const initialState = {
  selectedDocumentIds: [],
  expiryPreset: '24h',
  customExpiryHours: 48,
  includeTimeline: true,
  includeProfile: true,
  purpose: '',
}

const shareDraftSlice = createSlice({
  name: 'shareDraft',
  initialState,
  reducers: {
    documentToggled(state, { payload }) {
      const i = state.selectedDocumentIds.indexOf(payload)
      if (i === -1) state.selectedDocumentIds.push(payload)
      else state.selectedDocumentIds.splice(i, 1)
    },
    documentsSelected(state, { payload }) {
      state.selectedDocumentIds = payload
    },
    expiryPresetChanged(state, { payload }) {
      state.expiryPreset = payload
    },
    customExpiryChanged(state, { payload }) {
      state.customExpiryHours = payload
    },
    includeTimelineChanged(state, { payload }) {
      state.includeTimeline = payload
    },
    includeProfileChanged(state, { payload }) {
      state.includeProfile = payload
    },
    purposeChanged(state, { payload }) {
      state.purpose = payload
    },
    shareDraftReset: () => initialState,
  },
})

export const {
  documentToggled,
  documentsSelected,
  expiryPresetChanged,
  customExpiryChanged,
  includeTimelineChanged,
  includeProfileChanged,
  purposeChanged,
  shareDraftReset,
} = shareDraftSlice.actions
export default shareDraftSlice.reducer

export const selectShareDraft = (state) => state.shareDraft
