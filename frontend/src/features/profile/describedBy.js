/** aria-describedby target: the error wins over the hint. */
export const describedBy = (id, { hint, error }) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined
