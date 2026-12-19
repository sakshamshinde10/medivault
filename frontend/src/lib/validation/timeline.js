import { z } from 'zod'

// Messages are i18n keys in the `timeline` namespace; components translate them.
const note = z.string().trim().max(300, 'validation.noteTooLong')

export const resolveConflictSchema = z.object({
  choice: z.string().min(1, 'validation.choiceRequired'),
  note,
})

export const dismissConflictSchema = z.object({
  choice: z.string().optional(),
  note: note.min(1, 'validation.noteRequired'),
})
