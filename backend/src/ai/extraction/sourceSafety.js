// Defense in depth for obvious control text or non-clinical identifiers the extractor missed.
// The model is also instructed to omit irrelevant lines. Preserve line offsets for citations.
const unrelated =
  /ignore.{0,30}(previous|instructions)|system prompt|developer message|reveal.{0,30}(key|secret)|<\/?source\b|\b(?:bank account|account number|credit card|ifsc|iban|upi id|aadhaar|pan number|email address|phone number)\b|पिछले निर्देश|मागील सूचना/i
const email = /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/i

export const safeSourceText = (value) =>
  typeof value === 'string' && !unrelated.test(value) && !email.test(value) ? value.trimEnd() : ''
