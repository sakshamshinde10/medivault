/*
 * Carefully worded general educational descriptions for common medical terms and conditions.
 * Always displayed alongside the original medical term and clearly separated from patient-specific
 * clinical findings. Never asserts that a factor caused an individual patient's condition.
 */
const GLOSSARY = [
  {
    match: /type 2 diabetes|diabetes mellitus|diabetes/i,
    simpleExplanation:
      'A long-term condition where blood sugar (glucose) stays higher than normal because the body does not respond well to insulin or does not make enough of it.',
    commonCauses: [
      'Reduced response to insulin (insulin resistance)',
      'Gradual decrease in insulin production over time',
    ],
    contributingFactors: [
      'Family history of diabetes',
      'Low physical activity or diet high in refined sugars',
      'Higher body weight, age, or certain medicines (such as steroids)',
    ],
  },
  {
    match: /hypertension|high blood pressure/i,
    simpleExplanation:
      'High blood pressure. This means the pressure of blood against the walls of your arteries is higher than normal.',
    commonCauses: [
      'In most adults, no single cause is identified (primary hypertension)',
      'Sometimes linked to kidney, hormone, or blood-vessel conditions',
    ],
    contributingFactors: [
      'Higher salt intake, stress, or low physical activity',
      'Family history, advancing age, or tobacco/alcohol use',
    ],
  },
  {
    match: /an(a)?emia/i,
    simpleExplanation:
      'Lower-than-normal red blood cells or hemoglobin, meaning the blood carries less oxygen around the body.',
    commonCauses: [
      'Low iron, vitamin B12, or folate levels',
      'Blood loss or reduced red blood cell production',
    ],
    contributingFactors: [
      'Dietary gaps or difficulty absorbing nutrients',
      'Long-term health conditions or recent bleeding',
    ],
  },
  {
    match: /fever|febrile|viral/i,
    simpleExplanation:
      'A higher-than-normal body temperature, often part of the body’s response to an infection.',
    commonCauses: ['Viral or bacterial infections', 'Inflammatory responses'],
    contributingFactors: [
      'Recent exposure to illness or seasonal mosquito-borne infections',
      'Dehydration or lowered immunity',
    ],
  },
  {
    match: /asthma/i,
    simpleExplanation:
      'A condition where the airways in the lungs narrow and swell, which can make breathing harder.',
    commonCauses: ['Airway inflammation and sensitivity'],
    contributingFactors: [
      'Allergies, dust, smoke, or air pollution',
      'Cold air, viral respiratory infections, or exercise',
    ],
  },
  {
    match: /thyroid|hypothyroid|hyperthyroid/i,
    simpleExplanation:
      'A condition affecting the thyroid gland, which controls energy use and metabolism in the body.',
    commonCauses: ['Autoimmune thyroid conditions', 'Iodine imbalance or gland inflammation'],
    contributingFactors: ['Family history', 'Certain medications or hormonal changes'],
  },
]

export function getTermContext(term) {
  const s = String(term ?? '').trim()
  if (!s) return null
  return GLOSSARY.find((g) => g.match.test(s)) ?? null
}
