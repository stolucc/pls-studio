// The fit indices a Monte Carlo simulation reports for CB-SEM (no engine code: the
// simulation card imports it).

/**
 * The approximate fit indices a simulation reports for CB-SEM, with the usual cutoffs (Hu & Bentler 1999): a
 * replication whose index misses its cutoff counts as rejecting the model. Robust estimators: the robust index.
 */
export const MC_FIT_INDICES = [
  { id: 'cfi', label: 'CFI', cutoff: 0.95, poorBelow: true },
  { id: 'tli', label: 'TLI', cutoff: 0.95, poorBelow: true },
  { id: 'rmsea', label: 'RMSEA', cutoff: 0.06, poorBelow: false },
  { id: 'srmr', label: 'SRMR', cutoff: 0.08, poorBelow: false },
] as const;

export type McFitIndex = (typeof MC_FIT_INDICES)[number];

/**
 * Chen, Curran, Bollen, Kirby & Paxton (2008): RMSEA against .05 and .10, and its 90% confidence interval's lower
 * bound against .05 (the test of close fit) and upper bound against .10, each rejecting the model when above. A
 * design adds them with `rmseaTests`; `measure`: lavaan's fitMeasures name.
 */
export const MC_RMSEA_TESTS = [
  { id: 'rmsea05', label: 'RMSEA (.05)', cutoff: 0.05, poorBelow: false, measure: 'rmsea' },
  { id: 'rmsea10', label: 'RMSEA (.10)', cutoff: 0.1, poorBelow: false, measure: 'rmsea' },
  {
    id: 'rmseaLow05',
    label: 'RMSEA 90% CI lower bound (.05)',
    cutoff: 0.05,
    poorBelow: false,
    measure: 'rmsea.ci.lower',
  },
  {
    id: 'rmseaHigh10',
    label: 'RMSEA 90% CI upper bound (.10)',
    cutoff: 0.1,
    poorBelow: false,
    measure: 'rmsea.ci.upper',
  },
] as const;

/** A fit index or RMSEA test with its cutoff. */
export type McFitRule = McFitIndex | (typeof MC_RMSEA_TESTS)[number];

/** The rule of a fit parameter's key (fit:cfi, fit:rmsea05, …); undefined for the χ² test and other parameters. */
export const fitRuleOf = (key: string): McFitRule | undefined =>
  [...MC_FIT_INDICES, ...MC_RMSEA_TESTS].find((f) => `fit:${f.id}` === key);

/** The fitMeasures name a rule reads. */
export const fitMeasureOf = (rule: McFitRule) => ('measure' in rule ? rule.measure : rule.id);

/** Whether an index value misses its cutoff. */
export const poorFit = (index: McFitRule, v: number) =>
  index.poorBelow ? v < index.cutoff : v > index.cutoff;

/** The cutoff as a rule, e.g. "< 0.95" (poor fit). */
export const poorFitRule = (index: McFitRule) => `${index.poorBelow ? '<' : '>'} ${index.cutoff}`;
