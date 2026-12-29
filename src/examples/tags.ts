// What an example is about, as short tags for the home screen: derived from
// its definition (method, estimator, what the model and its card contain), so
// they stay true when an example changes; `tags` on the example adds more.

import type { PackageExample } from './packages';

const PANEL_TAGS: Record<string, string[]> = {
  growth: ['Longitudinal', 'Growth curve'],
  irt: ['Items', 'IRT'],
  lca: ['Items', 'Latent classes'],
  lmm: ['Mixed models', 'Multilevel'],
  glmm: ['Mixed models', 'Generalized linear mixed model'],
  gmm: ['Longitudinal', 'Growth mixture'],
  endo: ['Regression', 'Endogeneity'],
  match: ['Causal inference'],
  did: ['Causal inference', 'Difference-in-differences', 'Panel data'],
  regression: ['Regression'],
  rsa: ['Regression', 'Response surface'],
  nca: ['Necessary conditions'],
  ncadiff: ['Necessary conditions', 'Permutation test'],
  ncapower: ['Necessary conditions', 'Power analysis'],
  qca: ['Set-theoretic methods', 'fsQCA'],
  efa: ['Measurement', 'Factor analysis'],
  screen: ['Data screening'],
  explore: ['Basic statistics', 'Descriptives'],
  network: ['Networks', 'Partial correlations'],
  ega: ['Networks', 'EGA'],
  bcorrelation: ['Bayesian', 'Correlation'],
  bsem: ['Bayesian', 'CB-SEM'],
  ttest: ['Basic statistics', 't-test'],
  anova: ['Basic statistics', 'ANOVA'],
  rmanova: ['Basic statistics', 'ANOVA', 'Repeated measures'],
  manova: ['Basic statistics', 'MANOVA'],
  methodcompare: ['PLS-SEM', 'CB-SEM'],
  parcelallocation: ['CB-SEM', 'Parcels'],
  correlation: ['Basic statistics', 'Correlation'],
  contingency: ['Basic statistics', 'Contingency table'],
  freqtest: ['Basic statistics', 'Binomial test'],
  reliability: ['Basic statistics', 'Reliability'],
  bttest: ['Bayesian', 't-test'],
  banova: ['Bayesian', 'ANOVA'],
  brmanova: ['Bayesian', 'ANOVA', 'Repeated measures'],
  bregression: ['Bayesian', 'Regression'],
  bcontingency: ['Bayesian', 'Contingency table'],
  bbinomial: ['Bayesian', 'Binomial test'],
  chart: ['Charts'],
  bollenstine: ['Bootstrap', 'Model fit'],
  dynamicfit: ['Model fit', 'Dynamic fit cutoffs'],
  cbcompare: ['Parameter comparisons'],
  cbsam: ['Structural after measurement', 'Factor scores', 'Latent interactions'],
  cbcomposites: ['Composites', 'Henseler–Ogasawara specification'],
  cbiv: ['Instrumental variables', 'MIIV-2SLS', 'James-Stein'],
  cbmodels: ['Model comparison', 'Vuong test'],
  scoreweights: ['Factor scores'],
  plspredict: ['Prediction'],
  compare: ['Model comparison'],
  cta: ['Tetrad analysis'],
  minsample: ['Sample size'],
  pos: ['Segmentation'],
  mc: ['Simulation', 'Sample size'],
  riclpm: ['Longitudinal', 'Panel data', 'Cross-lagged'],
  lcs: ['Longitudinal', 'Latent change scores'],
  customml: ['Custom likelihood'],
  bmvreg: ['Bayesian', 'Regression'],
  efa2l: ['Measurement', 'Factor analysis', 'Multilevel'],
  missingdata: ['Missing data', 'Data screening'],
  quadml: ['Numerical integration'],
  dsem: ['Bayesian', 'Multilevel'],
  cmb: ['Measurement', 'Common method bias'],
  methodvariance: ['Measurement', 'Common method bias'],
  mtmm: ['Measurement', 'Multitrait-multimethod', 'Construct validity'],
  cmvbias: ['Measurement', 'Common method bias'],
  rmseasmalldf: ['Model fit', 'RMSEA'],
  classenum: ['Mixture', 'Latent class', 'Monte Carlo'],
  cvi: ['Measurement', 'Content validity'],
  scoretest: ['Measurement', 'Measurement invariance'],
  alignment: ['Measurement invariance', 'Multigroup', 'Alignment'],
  mnlfa: ['Measurement invariance', 'Items', 'DIF', 'MNLFA'],
  mnlfacont: ['Measurement invariance', 'DIF', 'MNLFA'],
  lsem: ['Measurement invariance', 'Local SEM'],
  dmacs: ['Measurement invariance', 'Effect sizes'],
  guidedinvariance: ['Measurement invariance', 'Effect sizes'],
  sempower: ['Power analysis', 'Sample size'],
  pwr: ['Basic statistics', 'Power analysis', 'Sample size'],
  pcor: ['Basic statistics', 'Partial correlations'],
  dominance: ['Regression', 'Effect sizes'],
  maihda: ['Mixed models', 'Multilevel', 'Intersectionality'],
  twin: ['Behaviour genetics', 'Twins', 'Heritability'],
  dsep: ['Path analysis', 'd-separation', 'Model fit'],
  tvem: ['Longitudinal', 'Time-varying effects'],
  dpm: ['Longitudinal', 'Panel models', 'Fixed effects'],
  km: ['Survival', 'Kaplan–Meier'],
  metasem: ['Meta-analysis'],
  semtree: ['SEM trees', 'Heterogeneity'],
  meta: ['Meta-analysis', 'Publication bias'],
  roc: ['Basic statistics', 'ROC curve', 'Diagnostic accuracy'],
  psem: ['Piecewise SEM', 'Path analysis', 'd-separation'],
  plsmultilevel: ['Multilevel', 'Random slopes'],
  regsem: ['Regularised SEM', 'Model modification'],
  hypotheses: ['Informative hypotheses', 'Bayes factors'],
  apim: ['Dyadic data', 'APIM', 'CB-SEM'],
  semsens: ['Sensitivity analysis', 'Unmeasured confounding'],
  medsens: ['Sensitivity analysis', 'Unmeasured confounding'],
};
/** Cards about the example's model: the model's method is a topic of the example. The other cards stand on their own. */
const MODEL_CARDS = new Set([
  'parcelallocation',
  'methodcompare',
  'bsem',
  'bollenstine',
  'dynamicfit',
  'cbcompare',
  'cbsam',
  'cbcomposites',
  'cbiv',
  'scoreweights',
  'plspredict',
  'compare',
  'cta',
  'minsample',
  'pos',
  'mc',
  'cmb',
  'regsem',
  'sempower',
  'metasem',
  'semtree',
  'plsmultilevel',
  'alignment',
  'semsens',
  'medsens',
  'scoretest',
  'cbmodels',
  'lsem',
  'dmacs',
  'guidedinvariance',
  'dsep',
  'psem',
  'hypotheses',
]);
const ASSESSMENT_TAGS: Record<string, string> = {
  predict: 'Prediction',
  blindfold: 'Blindfolding',
  compare: 'Model comparison',
  groups: 'Multigroup',
  cca: 'Confirmatory composite analysis',
};
const SEGMENTATION_TAGS: Record<string, string> = {
  rebus: 'Segmentation',
  fimix: 'Segmentation',
  pathmox: 'Segmentation',
  pos: 'Segmentation',
};

/** Mediation: some construct is both the head of one path and the tail of another. */
const hasMediation = (paths: [string, string][]) =>
  paths.some(([, to]) => paths.some(([from]) => from === to));

export function exampleTags(ex: PackageExample): string[] {
  const s = ex.settings;
  const out: string[] = [];
  const method = s.method ?? 'pls';
  // (an example that opens a card of its own, e.g. a regression or a t-test, is not about the model's method)
  const ofModel = !ex.panel || MODEL_CARDS.has(ex.panel.kind);
  if (ofModel && method === 'process') out.push('CPA', 'Mediation');
  else if (ofModel && method === 'cbsem') out.push(s.estimator === '2SLS' ? 'MIIV-2SLS' : 'CB-SEM');
  else if (ofModel) out.push(s.consistent ? 'PLSc' : 'PLS-SEM');
  if (ofModel && method === 'cbsem' && s.estimator && !['ML', '2SLS'].includes(s.estimator))
    out.push(s.estimator === 'RML' ? 'Robust ML' : s.estimator);
  if (s.missing === 'mi') out.push('Multiple imputation');
  if (s.missing === 'fiml') out.push('FIML');
  if (method === 'cbsem' && !ex.panel && ex.constructs.length && ex.paths.length === 0)
    out.push('CFA');
  if (ex.moderations?.length) out.push('Moderation');
  if (ex.copulas?.length) out.push('Endogeneity');
  if (method !== 'process' && hasMediation(ex.paths)) out.push('Mediation');
  if (ex.constructs.some((c) => c.components?.length)) out.push('Second-order');
  if (method === 'pls' && ex.constructs.some((c) => c.type === 'composite')) out.push('Composites');
  if (ex.multigroup || ex.assessment?.group) out.push('Multigroup');
  if (ex.multilevel) out.push('Multilevel');
  if (ex.esem) out.push('ESEM');
  if (ex.correlations?.some((k) => k[2] === 'indicator')) out.push('Correlated errors');
  if (ex.ordered?.length) out.push('Ordinal indicators');
  if (ex.constructs.some((c) => c.covariate)) out.push('Covariates');
  if (ex.constant || ex.means?.length) out.push('Mean structure');
  if (ex.panel)
    for (const p of [ex.panel, ...(ex.morePanels ?? [])]) out.push(...(PANEL_TAGS[p.kind] ?? []));
  if (ex.panel?.kind === 'endo' && ex.panel.method === 'iv') out.push('Instrumental variables');
  if (ex.panel?.kind === 'endo' && ex.panel.method === 'heckman') out.push('Sample selection');
  if (ex.panel?.kind === 'efa' && ex.panel.method === 'pca') out.push('PCA');
  if (ex.panel?.kind === 'match')
    out.push(ex.panel.method === 'weighting' ? 'Weighting' : 'Matching');
  if (ex.assessment) {
    const t = ASSESSMENT_TAGS[ex.assessment.tab];
    if (t && !out.includes(t)) out.push(t);
  }
  if (ex.segmentation) out.push(SEGMENTATION_TAGS[ex.segmentation.method ?? 'rebus']);
  if (ex.screening)
    out.push(ex.screening.tab === 'influence' ? 'Influential cases' : 'Data screening');
  if (ex.data.packageFile || ex.data.file)
    out.push(ex.data.packageFile ? 'File import' : 'Shipped data');
  // (data PLS Studio may not distribute: downloaded from their source when the example opens)
  if (ex.data.remote) out.push('Downloaded data');
  for (const t of ex.tags ?? []) if (!out.includes(t)) out.push(t);
  return [...new Set(out)];
}

/** Topics in alphabetical order (case-insensitive), each once: the home screen's topic filter. */
export function sortTopics(tags: Iterable<string>): string[] {
  return [...new Set(tags)].sort(
    (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }) || a.localeCompare(b),
  );
}

/** Every tag in use, in alphabetical order (the home screen's topic filter). */
export function allTags(examples: PackageExample[]): string[] {
  return sortTopics(examples.flatMap((e) => exampleTags(e)));
}

/**
 * The authors whose book, manual or paper an example reproduces (surnames, one tag each,
 * so that "Bollen" finds Bollen's own models and Bollen & Curran's): the home screen's
 * author filter. Package help pages without such a source carry none.
 */
const AUTHORS_BY_ID: Record<string, string[]> = {
  'lavaan-poldem': ['Bollen'],
  'miivsem-bollen': ['Bollen'],
  'bollen-union': ['Bollen'],
  'bollen-sympathy-anger': ['Bollen', 'Reisenzein'],
  'bollen-felson': ['Bollen'],
  'bollen-accessibility': ['Bollen'],
  'cardata-duncan': ['Fox', 'Weisberg'],
  'cardata-prestige': ['Fox', 'Weisberg'],
  'faraway-gala': ['Faraway'],
  'mass-menarche': ['Venables', 'Ripley'],
  'mass-quine': ['Venables', 'Ripley'],
  'mass-housing': ['Venables', 'Ripley'],
  'mass-birthwt': ['Venables', 'Ripley'],
  'nnet-birthwt': ['Venables', 'Ripley'],
  'stats-dobson': ['Dobson'],
  'stats-clotting': ['McCullagh', 'Nelder'],
  'datasets-attitude': ['Chatterjee', 'Price'],
  'datasets-swiss': ['Mosteller', 'Tukey'],
  'csem-itflex': ['Henseler'],
  'csem-yoo': ['Henseler'],
  'csem-bergami': ['Henseler'],
  'csem-switching': ['Henseler'],
  'csem-russett': ['Henseler'],
  'csem-lancelot': ['Henseler'],
  'seminr-corprep': ['Hair'],
  'seminr-influencer': ['Hair'],
  'did-mpdta': ['Callaway', 'Sant’Anna'],
  'plspm-fimix': ['Sarstedt'],
  'manymome-med': ['Hayes'],
  'manymome-modmed': ['Hayes'],
  'manymome-serial': ['Hayes'],
  'seminr-corprep-predict': ['Hair'],
  'seminr-corprep-cta': ['Hair'],
  'seminr-corprep-minsample': ['Hair', 'Kock', 'Hadaya'],
  'plspm-pos': ['Becker'],
  'lavaan-hs-bollenstine': ['Bollen', 'Stine'],
  'muthen-mc-cfa': ['Muthén'],
  'ronkko-evermann-null': ['Rönkkö', 'Evermann'],
  'ronkko-evermann-beta': ['Rönkkö', 'Evermann'],
  'henseler-beta5': ['Henseler', 'Dijkstra', 'Sarstedt', 'Ringle'],
  'henseler-n500': ['Henseler', 'Dijkstra', 'Sarstedt', 'Ringle'],
  'henseler-loadings': ['Henseler', 'Dijkstra', 'Sarstedt', 'Ringle'],
  'henseler-four': ['Henseler', 'Dijkstra', 'Sarstedt', 'Ringle'],
  'goodhue-sample-size': ['Goodhue', 'Lewis', 'Thompson'],
  'goodhue-nonnormal': ['Goodhue', 'Lewis', 'Thompson'],
  'henseler2015-split': ['Henseler', 'Ringle', 'Sarstedt'],
  'henseler2015-high': ['Henseler', 'Ringle', 'Sarstedt'],
  'henseler2015-unequal': ['Henseler', 'Ringle', 'Sarstedt'],
  'henseler2015-close': ['Henseler', 'Ringle', 'Sarstedt'],
  'ronkko-cho-one': ['Rönkkö', 'Cho'],
  'ronkko-cho-nine': ['Rönkkö', 'Cho'],
  'ronkko-cho-nine-items': ['Rönkkö', 'Cho'],
  'ronkko-cho-unequal': ['Rönkkö', 'Cho'],
  'franke-sarstedt-cutoff': ['Franke', 'Sarstedt'],
  'franke-sarstedt-unequal': ['Franke', 'Sarstedt'],
  'dijkstra-henseler-plsc': ['Dijkstra', 'Henseler'],
  'sarstedt-factor-weak': ['Sarstedt', 'Hair', 'Ringle', 'Thiele', 'Gudergan'],
  'sarstedt-factor-unequal': ['Sarstedt', 'Hair', 'Ringle', 'Thiele', 'Gudergan'],
  'sarstedt-composite-equal': ['Sarstedt', 'Hair', 'Ringle', 'Thiele', 'Gudergan'],
  'sarstedt-composite-unequal': ['Sarstedt', 'Hair', 'Ringle', 'Thiele', 'Gudergan'],
  'rhemtulla-composite-factor': ['Rhemtulla', 'van Bork', 'Borsboom'],
  'reinartz-power': ['Reinartz', 'Haenlein', 'Henseler'],
  'reinartz-weak': ['Reinartz', 'Haenlein', 'Henseler'],
  'nlme-hsb-null': ['Raudenbush', 'Bryk'],
  'nlme-hsb-random': ['McNeish', 'Kelley'],
  'nlme-hsb-cluster-robust': ['McNeish', 'Stapleton', 'Silverman'],
  'nlme-hsb-fixed-effects': ['McNeish', 'Kelley'],
  'nlme-hsb-within-between': ['Raudenbush', 'Bryk', 'Curran', 'Bauer'],
  'nls-within-between': ['Curran', 'Bauer'],
  'lavaan-poldem-sam': ['Rosseel', 'Loh', 'Skrondal', 'Laake'],
  'modsem-oneint-sam': ['Rosseel', 'Burghgraeve', 'Loh', 'Schermelleh-Engel'],
  'hancock-buehl-second-order-growth': ['Hancock', 'Buehl'],
  'hancock-harring-linear-growth': ['Hancock', 'Harring', 'Lawrence'],
  'burgoyne-composites': ['Henseler', 'Yu', 'Schamberger', 'Hancock', 'Schuberth', 'Burgoyne'],
  'lavaan-poldem-iv': ['Bollen', 'Burghgraeve', 'De Neve', 'Rosseel'],
  'lme4-dyestuff-reml': ['Bates', 'McNeish'],
  'lme4-dyestuff-ml': ['Bates', 'McNeish'],
  'nlme-growth-equal': ['McNeish', 'Matta'],
  'nlme-growth-occasion': ['McNeish', 'Matta'],
  'henseler-sarstedt-gof-correct': ['Henseler', 'Sarstedt'],
  'henseler-sarstedt-gof-misspecified': ['Henseler', 'Sarstedt'],
  'henseler-sarstedt-gof-omitted': ['Henseler', 'Sarstedt'],
  'goodhue-complex': ['Goodhue', 'Lewis', 'Thompson'],
  'kock-hadaya-sample-size': ['Kock', 'Hadaya'],
  'aguirre-reliability-medium': ['Aguirre-Urreta', 'Marakas', 'Ellis'],
  'aguirre-reliability-low': ['Aguirre-Urreta', 'Marakas', 'Ellis'],
  'aguirre-ronkko-percentile': ['Aguirre-Urreta', 'Rönkkö'],
  'aguirre-ronkko-bca': ['Aguirre-Urreta', 'Rönkkö'],
  'aguirre-ronkko-normal': ['Aguirre-Urreta', 'Rönkkö'],
  'aguirre-ronkko-correlated': ['Aguirre-Urreta', 'Rönkkö'],
  'chin-interaction-2': ['Chin', 'Marcolin', 'Newsted'],
  'chin-interaction-8': ['Chin', 'Marcolin', 'Newsted'],
  'chin-interaction-unequal': ['Chin', 'Marcolin', 'Newsted'],
  'qureshi-correlated': ['Qureshi', 'Compeau'],
  'qureshi-uncorrelated': ['Qureshi', 'Compeau'],
  'qureshi-small': ['Qureshi', 'Compeau'],
  'wolf-cfa-weak': ['Wolf', 'Harrington', 'Clark', 'Miller'],
  'wolf-mediation': ['Wolf', 'Harrington', 'Clark', 'Miller'],
  'wolf-single-indicator': ['Wolf', 'Harrington', 'Clark', 'Miller'],
  'curran-nonnormal': ['Curran', 'West', 'Finch'],
  'curran-misspecified': ['Curran', 'West', 'Finch'],
  'rhemtulla-categories-binary': ['Rhemtulla', 'Brosseau-Liard', 'Savalei'],
  'rhemtulla-categories-five': ['Rhemtulla', 'Brosseau-Liard', 'Savalei'],
  'rhemtulla-categories-asymmetric': ['Rhemtulla', 'Brosseau-Liard', 'Savalei'],
  'flora-curran-ten': ['Flora', 'Curran'],
  'flora-curran-twenty': ['Flora', 'Curran'],
  'hu-bentler-true': ['Hu', 'Bentler'],
  'hu-bentler-cross': ['Hu', 'Bentler'],
  'marsh-golden-m1': ['Marsh', 'Hau', 'Wen', 'Hu', 'Bentler'],
  'marsh-golden-m2': ['Marsh', 'Hau', 'Wen', 'Hu', 'Bentler'],
  'marsh-complex-m1': ['Marsh', 'Hau', 'Wen', 'Hu', 'Bentler'],
  'marsh-complex-m2': ['Marsh', 'Hau', 'Wen', 'Hu', 'Bentler'],
  'chen2008-m1-correct': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m1-smallest': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m1-moderate': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m1-severest': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m2-correct': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m2-smallest': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m2-moderate': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m2-severest': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m3-correct': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m3-smallest': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m3-moderate': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'chen2008-m3-severest': ['Chen', 'Curran', 'Bollen', 'Kirby', 'Paxton', 'RMSEA'],
  'bandalos2002-continuous': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat2-type1': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat2-type2': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat2-type3': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat3-type1': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat3-type2': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat3-type3': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat4-type1': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat4-type2': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-cat4-type3': ['Bandalos', 'Parcels', 'Ordinal'],
  'bandalos2002-study2': ['Bandalos', 'Parcels', 'Ordinal'],
  'cmv-survey': ['Lindell', 'Whitney', 'Williams', 'Richardson'],
  'brown-cluster-a-mtmm': ['Brown', 'Correlated uniqueness', 'MTMM'],
  'green-mood-mtmm': ['Brown', 'Green', 'Correlated uniqueness', 'MTMM'],
  'kenny-rmsea-small-df': ['Kenny', 'Kaniskan', 'McCoach'],
  'williams-cfa-marker': ['Williams', 'Hartman', 'Cavazotte', 'Marker variable', 'Reliability'],
  'williams-anderson-measured': [
    'Williams',
    'Anderson',
    'Common method variance',
    'Negative affectivity',
  ],
  'lindell-whitney-marker': ['Lindell', 'Whitney', 'Marker variable'],
  'siemsen-cmv-bias': ['Siemsen', 'Roth', 'Oliveira', 'Calculator'],
  'eid-sun-mtmm': ['Eid', 'CT-C(M−1)', 'MTMM'],
  'hair-mirror-unequal': ['Hair', 'Hult', 'Ringle', 'Sarstedt', 'Thiele'],
  'hair-mirror-equal': ['Hair', 'Hult', 'Ringle', 'Sarstedt', 'Thiele'],
  'hwang-gsca-misspecified': ['Hwang', 'Malhotra', 'Kim', 'Tomiuk', 'Hong'],
  'cho-components': ['Cho', 'Sarstedt', 'Hwang'],
  'cho-factors': ['Cho', 'Sarstedt', 'Hwang'],
  'mulder-riclpm': ['Mulder', 'Hamaker'],
  'nls-riclpm': ['Hamaker', 'Kuiper', 'Grasman'],
  'nls-lcmsr': ['Curran', 'Howard', 'Bainter', 'Lane', 'McGinley'],
  'nls-growth-distal-initial': ['McCormick', 'Curran', 'Hancock'],
  'nls-growth-distal-final': ['McCormick', 'Curran', 'Hancock'],
  'nls-growth-exponential': ['Browne', 'Preacher', 'Hancock'],
  'nls-growth-quadratic': ['Preacher', 'Hancock'],
  'lavaan-hs-guided-means': ['Hancock'],
  'beribisky-hancock-rmsead': ['Beribisky', 'Hancock'],
  'lee-hancock-icc-negligible': ['Lee', 'Hancock'],
  'hancock-power-planning': ['MacCallum', 'Browne', 'Sugawara', 'Hancock', 'Freeman', 'Feng'],
  'swiss-dominance': ['Budescu', 'Azen'],
  'evans2024-maihda': ['Evans', 'Leckie', 'Subramanian', 'Bell', 'Merlo'],
  'openmx-twindata-ace': ['Martin', 'Jardine', 'Neale'],
  'rigdon-determinacy': ['Rigdon', 'Becker', 'Sarstedt', 'Guttman'],
  'rigdon-sum-scores': ['Rigdon', 'Henseler'],
  'kolbe2024-ds14-mnlfa': ['Kolbe', 'Molenaar', 'Jak', 'Jorgensen', 'Bauer'],
  'bollen-union-dsep': ['Thoemmes', 'Rosseel', 'Textor', 'Shipley'],
  'mgcv-gamsim3-tvem': ['Wood', 'Tan', 'Shiyko', 'Li', 'Dierker'],
  'nls-tvem': ['Tan', 'Shiyko', 'Li', 'Dierker'],
  'dpm-wages': ['Allison', 'Williams', 'Moral-Benito'],
  'dynamic-hs-cfahb': ['Wolf', 'McNeish'],
  'dynamic-hs-cfaone': ['Wolf', 'McNeish'],
  'dynamic-hs-exactfit': ['Wolf', 'McNeish'],
  'dynamic-hs-equivtest': ['Wolf', 'McNeish', 'Yuan'],
  'dynamic-holzinger-dddfi': ['Wolf', 'McNeish'],
  'dynamic-example-catone': ['Wolf', 'McNeish'],
  'dynamic-example-cathb': ['Wolf', 'McNeish'],
  'dynamic-example-likertone': ['Wolf', 'McNeish'],
  'dynamic-example-likerthb': ['Wolf', 'McNeish'],
  'dynamic-example-nnorhb': ['Wolf', 'McNeish'],
};

export function exampleAuthors(ex: Pick<PackageExample, 'id'>): string[] {
  if (ex.id.startsWith('mplus-')) return ['Muthén'];
  return AUTHORS_BY_ID[ex.id] ?? [];
}
