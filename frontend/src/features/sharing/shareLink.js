/** The link a doctor opens; it carries the share code so the redeem form is pre-filled. */
export const shareLink = (code) =>
  `${window.location.origin}/doctor?code=${encodeURIComponent(code)}`
