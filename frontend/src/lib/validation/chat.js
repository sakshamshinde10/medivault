import { z } from 'zod'

// Messages are i18n keys in the `assistant` namespace; components translate them.
export const askSchema = z.object({
  question: z.string().trim().min(1, 'validation.required').max(300, 'validation.tooLong'),
})
