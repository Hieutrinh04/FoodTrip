// How the rules (rules.js) and the trained intent model (ml/assistant, on the
// Hugging Face Space) share the reading of a message.
//
// The model alone reads intents worse than the rules (77.3% vs 91.1% on the
// generated test split), but it is right on most messages the rules are unsure
// of. Measured on the 2026-11-27 Colab run (test 585 / hand-written 128):
//   rules only                                   91.1% / 93.8%
//   model whenever ≥ 0.6 sure (the old order)    83.1% / 93.8%
//   rules, unless rules < 0.7 and model ≥ 0.8    97.9% / 98.4%   ← used here
// The thresholds sit on a flat plateau (0.55–0.7 × 0.6–0.9 all give 97.4–97.9%).

/** Below this the rules' own guess is open to the model. */
export const RULES_UNSURE_BELOW = 0.7
/** The model must be at least this sure to replace the rules' guess. */
export const MODEL_SURE_FROM = 0.8

/**
 * @param {{ intent: string, confidence: number }} rule  ruleIntent(message)
 * @param {{ intent: string, confidence: number, slots?: object[] } | null} model  the Space's /predict, or null
 * @returns {{ intent: string, confidence: number, source: 'model' | 'rules', slots: object[] }}
 */
export function combineReadings(rule, model) {
  const slots = model?.slots ?? []
  // A clear food request stays one: the model was not trained to prefer it over FAQ intents.
  const modelWins = model && rule.intent !== 'find_food' && rule.confidence < RULES_UNSURE_BELOW && model.confidence >= MODEL_SURE_FROM
  return modelWins
    ? { intent: model.intent, confidence: model.confidence, source: 'model', slots }
    : { intent: rule.intent, confidence: rule.confidence, source: 'rules', slots }
}
