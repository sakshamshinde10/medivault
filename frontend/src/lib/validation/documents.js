import { z } from 'zod'

// Messages are i18n keys in the `documents` namespace; components translate them.
export const fieldEditSchema = z.object({
  value: z.string().trim().min(1, 'validation.required').max(120, 'validation.tooLong'),
})
