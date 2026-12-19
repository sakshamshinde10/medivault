import { formatDate } from '@/lib/date/format'

/**
 * Builds the plain-text visit summary from the passport data. Only facts from the records go in;
 * disagreements are stated as disagreements, and nothing is inferred.
 */
export function buildVisitSummary(passport, { t, td, lang }) {
  const date = (value) => formatDate(value, lang)
  const lines = [
    t('summary.title', { name: passport.patient.name }),
    t('summary.prepared', { date: date(passport.generatedAt) }),
    '',
    t('summary.allergies'),
    ...(passport.allergies.length
      ? passport.allergies.map((a) => `- ${a.substance} (${t(`reactions.${a.reaction}`)})`)
      : [`- ${t('summary.none')}`]),
    '',
    t('summary.medications'),
    ...(passport.medications.length
      ? passport.medications.map((m) => {
          const doses = m.doses.map((d) => `${d.value}, ${d.title} ${date(d.date)}`).join('; ')
          return `- ${m.name}: ${doses}${m.conflict ? ` (${t('summary.conflict')})` : ''}`
        })
      : [`- ${t('summary.none')}`]),
    '',
    t('summary.conditions'),
    ...(passport.conditions.length
      ? passport.conditions.map((c) => `- ${c.name} (${c.title}, ${date(c.date)})`)
      : [`- ${t('summary.none')}`]),
    '',
    t('summary.labs'),
    ...(passport.labs.length
      ? passport.labs.map(
          (l) =>
            `- ${td(`fields.${l.key}`)}: ${l.latest.value} ${l.unit} (${t(`summary.position.${l.position}`, l.reference)}), ${date(l.latest.date)}`,
        )
      : [`- ${t('summary.none')}`]),
  ]

  const questions = [
    ...passport.medications
      .filter((m) => m.conflict)
      .map((m) => t('summary.questionDose', { name: m.name })),
    ...passport.labs
      .filter((l) => l.position !== 'within')
      .map((l) => t('summary.questionLab', { name: td(`fields.${l.key}`) })),
  ]
  if (questions.length) lines.push('', t('summary.questions'), ...questions.map((q) => `- ${q}`))

  return lines.join('\n')
}
