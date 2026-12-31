// The home screen's examples by goal: the same goals as the Add-analysis dialog (analyses/catalog.ts). An example
// that opens a card of its own belongs to that analysis's goals; an example of a model belongs to the goals its
// topics name (growth → change over time, latent classes → subgroups…), and otherwise to "Test and improve my model".

import { goalsOfType, type GoalId } from '../analyses/catalog';

/** Topics that say what an example is for. Topics that only say where it comes from or how it is estimated have none. */
const TAG_GOALS: Record<string, GoalId> = {
  'Data screening': 'explore',
  Descriptives: 'explore',
  Distributions: 'explore',
  Charts: 'explore',
  'Missing data': 'explore',
  'Missing values': 'explore',
  'Multiple imputation': 'explore',
  'Influential cases': 'explore',

  't-test': 'compare',
  ANOVA: 'compare',
  MANOVA: 'compare',
  'Binomial test': 'compare',
  'Contingency table': 'compare',
  'Repeated measures': 'compare',
  'Informative hypotheses': 'compare',
  'Permutation test': 'compare',
  'Effect sizes': 'compare',

  Regression: 'relate',
  'Logistic regression': 'relate',
  'Multinomial outcome': 'relate',
  'Censored outcome': 'relate',
  'Ordinal outcome': 'relate',
  'Count data': 'relate',
  'Binomial counts': 'relate',
  'Zero-inflated': 'relate',
  'Hurdle model': 'relate',
  Correlation: 'relate',
  'Partial correlations': 'relate',
  'Mixed models': 'relate',
  'Generalized linear mixed model': 'relate',
  'Random slopes': 'relate',
  Multilevel: 'relate',
  'Clustered data': 'relate',
  'Two-level model': 'relate',
  'Response surface': 'relate',
  'ROC curve': 'relate',
  'Diagnostic accuracy': 'relate',
  Mediation: 'relate',
  Moderation: 'relate',
  Interaction: 'relate',
  CPA: 'relate',
  Intersectionality: 'relate',

  CFA: 'measure',
  'Factor analysis': 'measure',
  Measurement: 'measure',
  Items: 'measure',
  Reliability: 'measure',
  IRT: 'measure',
  'Ordinal indicators': 'measure',
  'Measurement invariance': 'measure',
  Alignment: 'measure',
  DIF: 'measure',
  MNLFA: 'measure',
  ESEM: 'measure',
  Bifactor: 'measure',
  'Second-order': 'measure',
  'Factor scores': 'measure',
  'Plausible values': 'measure',
  'Multitrait-multimethod': 'measure',
  'Construct validity': 'measure',
  'Common method bias': 'measure',
  'Content validity': 'measure',
  PCA: 'measure',
  'Tetrad analysis': 'measure',
  'Confirmatory composite analysis': 'measure',
  Parcels: 'measure',
  MIMIC: 'measure',

  'Path analysis': 'model',
  'Structural regression': 'model',
  'Non-recursive': 'model',
  'Model comparison': 'model',
  'Model fit': 'model',
  'Equivalent models': 'model',
  'Model modification': 'model',
  'Dynamic fit cutoffs': 'model',
  'Structural after measurement': 'model',
  'Latent interactions': 'model',
  'Regularised SEM': 'model',
  Prediction: 'model',
  Blindfolding: 'model',
  'Piecewise SEM': 'model',
  'd-separation': 'model',
  Multigroup: 'model',

  Longitudinal: 'time',
  'Growth curve': 'time',
  'Growth model': 'time',
  Growth: 'time',
  'Panel model': 'time',
  'Panel models': 'time',
  'Panel data': 'time',
  Autoregressive: 'time',
  'Cross-lagged': 'time',
  'Time series': 'time',
  'Time-varying effects': 'time',
  'Latent change scores': 'time',
  'Survival analysis': 'time',
  Survival: 'time',
  'Kaplan–Meier': 'time',
  'Fixed effects': 'time',

  'Causal inference': 'causal',
  Endogeneity: 'causal',
  'Instrumental variables': 'causal',
  'Difference-in-differences': 'causal',
  Matching: 'causal',
  'Sensitivity analysis': 'causal',
  'Unmeasured confounding': 'causal',
  'Sample selection': 'causal',

  'Latent classes': 'classes',
  'Latent class': 'classes',
  Mixture: 'classes',
  'Growth mixture': 'classes',
  Segmentation: 'classes',
  Heterogeneity: 'classes',
  'SEM trees': 'classes',

  Networks: 'networks',
  EGA: 'networks',

  'Necessary conditions': 'conditions',
  'Set-theoretic methods': 'conditions',
  fsQCA: 'conditions',

  'Twin model': 'pairs',
  Twins: 'pairs',
  Heritability: 'pairs',
  'Behaviour genetics': 'pairs',
  'Dyadic data': 'pairs',
  APIM: 'pairs',

  'Meta-analysis': 'combine',
  'Publication bias': 'combine',

  'Sample size': 'plan',
  'Power analysis': 'plan',
  'Monte Carlo': 'plan',
  'Factor population': 'plan',
  'Composite population': 'plan',
};

/** The goals of an example, from the card it opens and its topics; an example of a model has at least "Test and improve my model". */
export function exampleGoals(tags: string[], panelKind?: string): GoalId[] {
  const goals = new Set<GoalId>(panelKind ? goalsOfType(panelKind) : []);
  for (const t of tags) {
    const g = TAG_GOALS[t];
    if (g) goals.add(g);
  }
  if (goals.size === 0) goals.add('model');
  return [...goals];
}

/** The examples to start with: one per common first question, each with what it shows. */
export const STARTERS: { id: string; lesson: string }[] = [
  {
    id: 'stats-ttest-mtcars',
    lesson: 'Compare two groups: a t-test, with Welch’s correction and the effect size',
  },
  { id: 'datasets-attitude', lesson: 'Predict an outcome: a multiple linear regression' },
  {
    id: 'psych-alpha-neuroticism',
    lesson: 'How reliable is a scale: Cronbach’s α and McDonald’s ω',
  },
  { id: 'lavaan-hs', lesson: 'Your first factor model: a three-factor CFA (CB-SEM)' },
  { id: 'seminr-mobi', lesson: 'Your first PLS-SEM model: customer satisfaction' },
  { id: 'poldem', lesson: 'A full structural model: factors and the paths between them' },
  { id: 'manymome-med', lesson: 'Mediation: an indirect effect with a bootstrap interval' },
  { id: 'lavaan-growth', lesson: 'Change over time: a linear latent growth curve' },
];
