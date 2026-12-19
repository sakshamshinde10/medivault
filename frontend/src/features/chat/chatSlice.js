import { createSlice, nanoid } from '@reduxjs/toolkit'

/*
 * Conversation state. Messages hold the question text or the structured result from the
 * assistant; the UI words results in the active language, so switching language re-words them.
 */
const chatSlice = createSlice({
  name: 'chat',
  initialState: { draft: '', activeSessionId: null, isResponding: false, messages: [] },
  reducers: {
    draftChanged(state, { payload }) {
      state.draft = payload
    },
    sessionSelected(state, { payload }) {
      state.activeSessionId = payload
      state.draft = ''
    },
    respondingChanged(state, { payload }) {
      state.isResponding = payload
    },
    messageAdded: {
      reducer(state, { payload }) {
        state.messages.push(payload)
      },
      // role: 'user' | 'assistant' | 'error'
      prepare({ role, text = null, result = null }) {
        return { payload: { id: nanoid(), role, text, result } }
      },
    },
    chatCleared(state) {
      state.messages = []
    },
  },
})

export const { draftChanged, sessionSelected, respondingChanged, messageAdded, chatCleared } =
  chatSlice.actions
export default chatSlice.reducer

export const selectChatDraft = (state) => state.chat.draft
export const selectActiveSessionId = (state) => state.chat.activeSessionId
export const selectIsResponding = (state) => state.chat.isResponding
export const selectMessages = (state) => state.chat.messages
