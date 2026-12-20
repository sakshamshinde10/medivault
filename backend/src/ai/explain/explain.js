import { LANGUAGE_INSTRUCTIONS, violation } from './style.js'

const KEY_LABEL = {
  hemoglobin: 'Hemoglobin (blood test)',
  wbc: 'White blood cell count (blood test)',
  platelets: 'Platelet count (blood test)',
  medication: 'Medicine',
  dose: 'Medicine dose',
  frequency: 'How often a medicine is taken',
  diagnosis: 'Diagnosis written in the document',
  followUp: 'Follow-up advised',
  prescriber: 'Prescribing doctor',
}
export const explainable = (key) => key in KEY_LABEL

/** Only the facts the explanation needs. No name, contact details or document text. */
export function buildFacts({
  field,
  doc,
  lab,
  position,
  previous,
  conflictSides,
  age,
  gender,
  language,
}) {
  const statusLabel =
    field.state === 'confirmed'
      ? 'Patient-confirmed'
      : field.state === 'edited'
        ? 'Patient-edited'
        : 'AI-extracted (not yet confirmed by patient)'
  const lines = [
    `Item: ${KEY_LABEL[field.key] ?? field.key}`,
    `Value as written in the document: ${field.value ?? 'NOT READ CLEARLY'}${field.unit ? ` ${field.unit}` : ''}`,
    `Document type: ${doc.type}, dated ${doc.date}`,
    `Verification status: ${statusLabel}`,
  ]
  if (field.confidence != null && field.confidence < 0.6) {
    lines.push('Reading confidence: LOW. The text was hard to read, so be careful.')
  }
  if (lab) {
    lines.push(
      `Usual range: ${lab.reference.low} to ${lab.reference.high} ${lab.unit ?? ''}`.trim(),
    )
    if (position) lines.push(`Position against the range: ${position}`)
    if (previous)
      lines.push(`Earlier reading: ${previous.value} ${lab.unit ?? ''} on ${previous.date}`.trim())
  }
  if (conflictSides?.length) {
    lines.push(
      `The documents DISAGREE: ${conflictSides.map((s) => `${s.value} (${s.date})`).join(' versus ')}`,
    )
  }
  if (age != null) lines.push(`Patient age: ${age} years${gender ? `, ${gender}` : ''}`)
  lines.push(`Answer in: ${LANGUAGE_INSTRUCTIONS[language] ?? 'English'}`)
  return lines.join('\n')
}

const DEVANAGARI_DIGITS = '०१२३४५६७८९'
const toAsciiDigits = (text) => text.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
const numbersIn = (text) =>
  new Set(
    toAsciiDigits(text)
      .match(/\d+(?:[.,]\d+)?/g)
      ?.map((n) => n.replace(',', '.')) ?? [],
  )

/** Every number in the answer must come from the facts. A changed number is a wrong medical fact. */
export function unknownNumbers(text, facts) {
  const allowed = numbersIn(facts)
  return [...numbersIn(text)].filter((n) => !allowed.has(n) && !allowed.has(String(Number(n))))
}

/** Safe plain text used when the model is unavailable or keeps missing the style guide. */
export function fallbackExplanation({ field, lab, position }) {
  if (field.value == null) {
    return 'This value could not be read clearly from the document. Please check the original paper or ask your doctor.'
  }
  if (lab && position) {
    const where = { below: 'below', above: 'above', within: 'within' }[position]
    return `Your result is ${field.value} ${field.unit ?? ''}, which is ${where} the usual range of ${lab.reference.low} to ${lab.reference.high}. A single number does not tell the whole story. Please show this report to your doctor, who can explain what it means for you.`.replace(
      '  ',
      ' ',
    )
  }
  return `This was read from your document as "${field.value}". Please check it against the original paper, and ask your doctor if anything is unclear.`
}

/**
 * Asks the model, checks the answer against the style guide, retries once with the reason, and
 * falls back to a safe fixed text. Returns { text, source } with source "ai" or "template".
 */
export async function explain({ writer, facts, fallbackInput, language = 'en' }) {
  let hint = ''
  let lastProblem = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = (await writer.write({ prompt: `${facts}${hint}` }))?.trim()
      const extra = unknownNumbers(text ?? '', facts)
      const problem =
        violation(text, language) ??
        (extra.length
          ? `The answer contains numbers that are not in the facts (${extra.join(', ')}). Use only the numbers given.`
          : null)
      lastProblem = problem
      if (!problem) return { text, source: 'ai' }
      hint = `\n\nCorrection needed: ${problem}`
    } catch {
      break
    }
  }
  return { text: fallbackExplanation(fallbackInput), source: 'template', problem: lastProblem }
}
