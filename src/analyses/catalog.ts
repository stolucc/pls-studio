// How the Add-analysis dialog organises the analyses: by what the user wants to find out (the goal), with the data
// each one needs as filter tags, search synonyms (an analysis is found by the name a user knows it by), suggestions
// from the open data and model, and a short question flow ("Help me choose") that leads to two or three analyses.
//
// Every Add-menu entry of every analysis has exactly one place here (catalog.test.ts checks it), so an analysis
// added to the registry without a place fails the tests instead of vanishing from the dialog.

import type { AnalysisCtx, AnalysisType } from './types';

export type GoalId =
  | 'explore'
  | 'compare'
  | 'relate'
  | 'measure'
  | 'agree'
  | 'model'
  | 'time'
  | 'causal'
  | 'classes'
  | 'networks'
  | 'conditions'
  | 'pairs'
  | 'combine'
  | 'plan'
  | 'report';

export interface Goal {
  id: GoalId;
  title: string;
  /** The question the goal answers, in the user's words. */
  question: string;
}

export const GOALS: Goal[] = [
  {
    id: 'explore',
    title: 'Explore and screen data',
    question: 'What do my variables look like? Are there outliers or missing values?',
  },
  {
    id: 'compare',
    title: 'Compare groups or conditions',
    question: 'Do means or proportions differ between groups or occasions?',
  },
  {
    id: 'relate',
    title: 'Relationships and prediction',
    question: 'How are variables related? Which ones predict an outcome?',
  },
  {
    id: 'measure',
    title: 'Measure a construct',
    question: 'Do my items measure what they should, reliably and in the same way in every group?',
  },
  {
    id: 'agree',
    title: 'Agreement between raters',
    question: 'Do raters, judges or measurement methods agree?',
  },
  {
    id: 'model',
    title: 'Test and improve my model',
    question: 'Does the model on the canvas fit, and how can it be checked, compared or improved?',
  },
  {
    id: 'time',
    title: 'Change over time',
    question: 'How do people change over time? When does an event happen?',
  },
  {
    id: 'causal',
    title: 'Causal effects',
    question: 'What is the effect of a treatment or exposure, and how robust is it to confounding?',
  },
  {
    id: 'classes',
    title: 'Find subgroups',
    question: 'Are there hidden groups of people with different patterns or different models?',
  },
  {
    id: 'networks',
    title: 'Networks of variables',
    question: 'How are many variables connected to each other?',
  },
  {
    id: 'conditions',
    title: 'Necessary and sufficient conditions',
    question: 'Which conditions must be present for an outcome, or are enough for it?',
  },
  {
    id: 'pairs',
    title: 'Twins and couples',
    question: 'How much of a trait is heritable? How do partners influence each other?',
  },
  {
    id: 'combine',
    title: 'Combine studies',
    question: 'What do several published studies show together (meta-analysis)?',
  },
  {
    id: 'plan',
    title: 'Plan a study',
    question: 'How many cases do I need? How much power will my study have?',
  },
  {
    id: 'report',
    title: 'Report',
    question: 'Write up the methods and check what reviewers ask for.',
  },
];

/** What an analysis needs or offers, as filter chips. */
export type DataTag =
  | 'canvas'
  | 'groups'
  | 'repeated'
  | 'nested'
  | 'binary'
  | 'count'
  | 'ordinal'
  | 'nominal'
  | 'event'
  | 'raters'
  | 'bayes'
  | 'nodata';

export const TAGS: { id: DataTag; label: string; help: string }[] = [
  { id: 'canvas', label: 'Uses my model', help: 'works on the model drawn on the Model tab' },
  {
    id: 'groups',
    label: 'Compares groups',
    help: 'a grouping variable (treatment, country, sex…)',
  },
  { id: 'repeated', label: 'Repeated measures', help: 'the same cases measured more than once' },
  { id: 'nested', label: 'Nested / multilevel', help: 'cases in clusters (pupils in schools…)' },
  { id: 'binary', label: 'Yes/no outcome', help: 'a variable with two values' },
  { id: 'count', label: 'Counts', help: 'an outcome counting events (0, 1, 2…)' },
  { id: 'ordinal', label: 'Ordered categories', help: 'Likert items, grades' },
  { id: 'nominal', label: 'Categories', help: 'unordered categories' },
  { id: 'event', label: 'Time to event', help: 'how long until something happens' },
  { id: 'raters', label: 'Raters', help: 'several raters or judges of the same cases' },
  { id: 'bayes', label: 'Bayesian', help: 'Bayes factors and posterior distributions' },
  { id: 'nodata', label: 'No data needed', help: 'planning: works from expected values' },
];

interface Place {
  goal: GoalId;
  tags?: DataTag[];
  /** Other names and terms a user may search for. */
  keywords?: string;
}

/** Where each Add-menu entry goes: the key is the analysis id and the entry title ("id|title"), or "id|*" for all of an analysis's entries. */
const PLACES: Record<string, Place> = {
  // explore
  'screen|*': { goal: 'explore', keywords: 'normality outliers mardia skewness kurtosis checks' },
  'explore|*': {
    goal: 'explore',
    tags: ['groups'],
    keywords: 'descriptive statistics mean sd median summary frequencies normality',
  },
  'missingdata|*': {
    goal: 'explore',
    keywords: 'missing values mcar little test dropout patterns em',
  },
  'chart|*': { goal: 'explore', keywords: 'plot graph figure chart' },
  'influence|*': {
    goal: 'explore',
    tags: ['canvas'],
    keywords: 'outliers cook distance leverage influential cases',
  },

  // compare
  'ttest|Independent-samples t-test': {
    goal: 'compare',
    tags: ['groups'],
    keywords: 'two groups means student welch mann whitney wilcoxon rank sum nonparametric',
  },
  'ttest|Paired-samples t-test': {
    goal: 'compare',
    tags: ['repeated'],
    keywords: 'before after pre post dependent wilcoxon signed rank nonparametric',
  },
  'ttest|One-sample t-test': { goal: 'compare', keywords: 'test value mean wilcoxon' },
  'anova|ANOVA': {
    goal: 'compare',
    tags: ['groups'],
    keywords: 'f test one-way two-way factorial post hoc tukey kruskal wallis analysis of variance',
  },
  'anova|ANCOVA': {
    goal: 'compare',
    tags: ['groups'],
    keywords: 'covariate adjusted means analysis of covariance',
  },
  'rmanova|*': {
    goal: 'compare',
    tags: ['repeated'],
    keywords: 'within subjects sphericity greenhouse geisser friedman mixed anova',
  },
  'manova|*': {
    goal: 'compare',
    tags: ['groups'],
    keywords: 'multivariate analysis of variance wilks pillai several outcomes',
  },
  'contingency|*': {
    goal: 'compare',
    tags: ['nominal', 'groups'],
    keywords: 'chi square crosstab cross tabulation fisher exact association mcnemar odds ratio',
  },
  'freqtest|Binomial test': { goal: 'compare', tags: ['binary'], keywords: 'proportion exact' },
  'freqtest|Multinomial test': {
    goal: 'compare',
    tags: ['nominal'],
    keywords: 'goodness of fit chi square proportions',
  },
  'freqtest|Cochran’s Q': {
    goal: 'compare',
    tags: ['binary', 'repeated'],
    keywords: 'mcnemar related proportions',
  },
  'bttest|Bayesian independent-samples t-test': {
    goal: 'compare',
    tags: ['groups', 'bayes'],
    keywords: 'bayes factor two groups means',
  },
  'bttest|Bayesian paired-samples t-test': {
    goal: 'compare',
    tags: ['repeated', 'bayes'],
    keywords: 'bayes factor before after',
  },
  'bttest|Bayesian one-sample t-test': {
    goal: 'compare',
    tags: ['bayes'],
    keywords: 'bayes factor test value',
  },
  'banova|*': { goal: 'compare', tags: ['groups', 'bayes'], keywords: 'bayes factor anova' },
  'brmanova|*': {
    goal: 'compare',
    tags: ['repeated', 'bayes'],
    keywords: 'bayes factor within subjects',
  },
  'bcontingency|*': {
    goal: 'compare',
    tags: ['nominal', 'bayes'],
    keywords: 'bayes factor crosstab association',
  },
  'bbinomial|*': {
    goal: 'compare',
    tags: ['binary', 'bayes'],
    keywords: 'bayes factor proportion',
  },
  'hypmeans|*': {
    goal: 'compare',
    tags: ['groups', 'bayes'],
    keywords: 'order restricted informative hypotheses gorica expected order of means',
  },

  // relate
  'correlation|*': {
    goal: 'relate',
    keywords: 'association pearson spearman kendall polychoric correlation matrix',
  },
  'pcor|*': { goal: 'relate', keywords: 'controlling for semi-partial part correlation' },
  'bcorrelation|*': { goal: 'relate', tags: ['bayes'], keywords: 'bayes factor correlation' },
  'regression|Linear regression': {
    goal: 'relate',
    keywords: 'ols multiple regression predict continuous outcome lm moderation interaction',
  },
  'regression|Logistic regression': {
    goal: 'relate',
    tags: ['binary'],
    keywords: 'logit odds ratio binary outcome predict probability',
  },
  'regression|Count regression': {
    goal: 'relate',
    tags: ['count'],
    keywords: 'poisson negative binomial rate ratio',
  },
  'regression|Zero-inflated and hurdle count models': {
    goal: 'relate',
    tags: ['count'],
    keywords: 'excess zeros hurdle poisson negative binomial',
  },
  'regression|Ordinal regression': {
    goal: 'relate',
    tags: ['ordinal'],
    keywords: 'proportional odds ordered logit likert outcome',
  },
  'regression|Multinomial regression': {
    goal: 'relate',
    tags: ['nominal'],
    keywords: 'categorical outcome multinomial logit',
  },
  'regression|Censored (tobit) regression': {
    goal: 'relate',
    keywords: 'censoring limit floor ceiling tobit',
  },
  'regression|Survival analysis': {
    goal: 'time',
    tags: ['event'],
    keywords: 'cox proportional hazards time to event',
  },
  'dominance|*': {
    goal: 'relate',
    keywords: 'relative importance predictors share of r squared',
  },
  'maihda|*': {
    goal: 'relate',
    tags: ['nested', 'groups'],
    keywords: 'intersectionality intersectional strata multilevel inequality',
  },
  'discrim|*': {
    goal: 'relate',
    tags: ['groups', 'nominal'],
    keywords: 'lda linear discriminant classification predict group membership',
  },
  'cancorr|*': { goal: 'relate', keywords: 'two sets of variables multivariate canonical' },
  'loglinear|*': {
    goal: 'relate',
    tags: ['nominal'],
    keywords: 'multiway frequency table association hierarchical loglinear',
  },
  'customml|*': { goal: 'relate', keywords: 'maximum likelihood own model expressions' },
  'bmvreg|*': {
    goal: 'relate',
    tags: ['bayes'],
    keywords: 'several outcomes multivariate regression var vector autoregression',
  },
  'bregression|*': {
    goal: 'relate',
    tags: ['bayes'],
    keywords: 'bayes factor model averaging inclusion',
  },
  'rsa|*': {
    goal: 'relate',
    keywords: 'response surface congruence fit discrepancy polynomial',
  },
  'roc|*': {
    goal: 'relate',
    tags: ['binary'],
    keywords: 'diagnostic test accuracy auc sensitivity specificity cut-off',
  },
  'lmm|*': {
    goal: 'relate',
    tags: ['nested'],
    keywords: 'mixed model random effects hierarchical linear model hlm lme4 clustered',
  },
  'glmm|*': {
    goal: 'relate',
    tags: ['nested', 'binary', 'count'],
    keywords: 'mixed logistic poisson random effects clustered',
  },

  // time
  'km|*': {
    goal: 'time',
    tags: ['event'],
    keywords: 'survival curve log rank kaplan meier time to event',
  },
  'arima|*': {
    goal: 'time',
    keywords: 'time series forecast autocorrelation box jenkins',
  },
  'growth|*': {
    goal: 'time',
    tags: ['repeated'],
    keywords: 'trajectory latent growth curve change lgm',
  },
  'longinvariance|*': {
    goal: 'time',
    tags: ['repeated'],
    keywords: 'measurement invariance over time occasions',
  },
  'riclpm|*': {
    goal: 'time',
    tags: ['repeated'],
    keywords: 'cross lagged panel reciprocal effects within person',
  },
  'dpm|*': {
    goal: 'time',
    tags: ['repeated'],
    keywords: 'panel fixed effects lagged effects',
  },
  'tvem|*': {
    goal: 'time',
    tags: ['repeated'],
    keywords: 'intensive longitudinal ema time varying effects',
  },
  'lcs|*': { goal: 'time', tags: ['repeated'], keywords: 'change score dual change coupling' },
  'gmm|*': {
    goal: 'time',
    tags: ['repeated'],
    keywords: 'trajectory classes lcga latent class growth subgroups',
  },
  'dsem|*': {
    goal: 'time',
    tags: ['repeated', 'nested', 'bayes'],
    keywords: 'intensive longitudinal ema experience sampling diary dynamic sem stan',
  },

  // measure
  'reliability|Scale reliability': {
    goal: 'measure',
    keywords: 'cronbach alpha omega internal consistency glb item analysis',
  },
  'efa|Exploratory factor analysis': {
    goal: 'measure',
    keywords: 'factors dimensions exploratory parallel analysis rotation',
  },
  'efa|Principal component analysis': {
    goal: 'measure',
    keywords: 'components dimension reduction pca',
  },
  'efa2l|*': { goal: 'measure', tags: ['nested'], keywords: 'multilevel efa within between' },
  'muml|*': { goal: 'measure', tags: ['nested'], keywords: 'multilevel cfa within between' },
  'cmb|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'common method bias variance harman vif',
  },
  'methodvariance|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'common method variance marker variable ulmc',
  },
  'cmvbias|*': { goal: 'measure', tags: ['nodata'], keywords: 'common method bias calculator' },
  'mtmm|*': {
    goal: 'measure',
    keywords: 'multitrait multimethod construct validity convergent discriminant',
  },
  'cvi|*': {
    goal: 'measure',
    tags: ['raters'],
    keywords: 'content validity expert ratings relevance',
  },
  'scoretest|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'measurement invariance continuous covariate parameter instability',
  },
  'guidedinvariance|*': {
    goal: 'measure',
    tags: ['canvas', 'groups'],
    keywords: 'measurement invariance configural metric scalar strict multigroup cfa',
  },
  'alignment|*': {
    goal: 'measure',
    tags: ['canvas', 'groups'],
    keywords: 'approximate measurement invariance many groups countries',
  },
  'dmacs|*': {
    goal: 'measure',
    tags: ['canvas', 'groups'],
    keywords: 'effect size measurement invariance non-invariance',
  },
  'mnlfa|*': {
    goal: 'measure',
    tags: ['binary'],
    keywords: 'dif differential item functioning moderated',
  },
  'mnlfacont|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'dif differential item functioning moderated',
  },
  'lsem|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'moderator local structural equation continuous invariance',
  },
  'mimicdif|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'dif differential item functioning mimic',
  },
  'irt|*': {
    goal: 'measure',
    tags: ['binary', 'ordinal'],
    keywords: 'item response theory rasch 2pl 3pl graded response difficulty discrimination',
  },
  'quadml|Integration ML': {
    goal: 'measure',
    keywords: 'numerical integration count censored categorical survival mplus',
  },
  'quadml|Count indicators: the diagram by integration': {
    goal: 'model',
    tags: ['canvas', 'count'],
    keywords: 'poisson negative binomial count indicators',
  },
  'scoreweights|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'factor scores weights save scores',
  },
  'cbdiscriminant|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'discriminant validity factor correlations htmt',
  },
  'cca|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'composite measurement pls validity reliability',
  },
  'cta|*': {
    goal: 'measure',
    tags: ['canvas'],
    keywords: 'reflective formative tetrad',
  },

  // agree
  'reliability|Intraclass correlation': {
    goal: 'agree',
    tags: ['raters'],
    keywords: 'icc inter-rater reliability agreement',
  },
  'reliability|Cohen’s kappa': {
    goal: 'agree',
    tags: ['raters', 'nominal'],
    keywords: 'inter-rater agreement two raters',
  },
  'reliability|Bland–Altman': {
    goal: 'agree',
    keywords: 'method comparison limits of agreement',
  },
  'reliability|Fleiss’ kappa': {
    goal: 'agree',
    tags: ['raters', 'nominal'],
    keywords: 'inter-rater agreement several raters',
  },
  'reliability|Krippendorff’s alpha': {
    goal: 'agree',
    tags: ['raters'],
    keywords: 'inter-rater agreement content analysis coding',
  },
  'reliability|Gwet’s AC1 / AC2': {
    goal: 'agree',
    tags: ['raters', 'nominal'],
    keywords: 'inter-rater agreement kappa paradox',
  },
  'reliability|Kendall’s W': {
    goal: 'agree',
    tags: ['raters', 'ordinal'],
    keywords: 'concordance rankings',
  },

  // model
  'bollenstine|*': { goal: 'model', tags: ['canvas'], keywords: 'bootstrap chi square fit' },
  'cbcompare|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'critical ratios difference between estimates',
  },
  'cbsam|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'structural after measurement factor score regression robust',
  },
  'cbcomposites|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'composites cb-sem specification',
  },
  'cbiv|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'miiv 2sls instrumental variables robust estimator',
  },
  'localfit|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'residuals local misfit srmr exact fit',
  },
  'dsep|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'd-separation conditional independence basis set',
  },
  'cbmodels|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'chi square difference nested non-nested vuong aic bic compare models',
  },
  'epcequiv|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'modification indices expected parameter change misspecification power',
  },
  'specsearch|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'specification search optional arrows model selection',
  },
  'equivalent|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'equivalent models lee hershberger',
  },
  'lmwald|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'lagrange multiplier wald modification indices free drop parameters',
  },
  'hypotheses|*': {
    goal: 'model',
    tags: ['canvas', 'bayes'],
    keywords: 'informative hypotheses order restricted gorica parameters',
  },
  'regsem|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'lasso ridge elastic net penalized regularized',
  },
  'dynamicfit|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'fit index cutoffs cfi rmsea srmr hu bentler',
  },
  'rmseasmalldf|*': {
    goal: 'model',
    tags: ['nodata'],
    keywords: 'rmsea small degrees of freedom',
  },
  'bsem|*': {
    goal: 'model',
    tags: ['canvas', 'bayes'],
    keywords: 'bayesian sem mcmc blavaan priors',
  },
  'methodcompare|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'pls versus cb-sem compare estimators',
  },
  'parcelallocation|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'parcels item parcelling allocation',
  },
  'plspredict|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'prediction out of sample q2 predict rmse mae',
  },
  'blindfold|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'q2 stone geisser predictive relevance',
  },
  'compare|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'model comparison pls bic akaike weights cvpat',
  },
  'mga|*': {
    goal: 'model',
    tags: ['canvas', 'groups'],
    keywords: 'multigroup analysis micom invariance of composites group differences',
  },
  'plsmultilevel|*': {
    goal: 'model',
    tags: ['canvas', 'nested'],
    keywords: 'multilevel pls clusters random slopes',
  },
  'nonlinear|*': {
    goal: 'model',
    tags: ['canvas'],
    keywords: 'nonlinear quadratic warppls causality',
  },
  'psem|*': {
    goal: 'model',
    tags: ['canvas', 'nested', 'binary', 'count'],
    keywords: 'piecewise sem path analysis mixed models ecology d-separation fisher c',
  },

  // causal
  'match|*': {
    goal: 'causal',
    tags: ['groups'],
    keywords: 'propensity score matching weighting treatment effect ate att observational',
  },
  'did|*': {
    goal: 'causal',
    tags: ['repeated', 'groups'],
    keywords: 'difference in differences policy evaluation panel staggered',
  },
  'endo|*': {
    goal: 'causal',
    tags: ['canvas'],
    keywords: 'endogeneity instrumental variables 2sls gaussian copula heckman selection',
  },
  'medsens|*': {
    goal: 'causal',
    keywords: 'mediation sensitivity confounder indirect effect',
  },
  'semsens|*': {
    goal: 'causal',
    tags: ['canvas'],
    keywords: 'sensitivity analysis unmeasured confounder phantom variable',
  },

  // classes
  'lca|*': {
    goal: 'classes',
    tags: ['nominal'],
    keywords: 'latent class analysis subgroups types categorical items',
  },
  'mixture|*': {
    goal: 'classes',
    keywords: 'latent profile analysis mixture modelling latent transition subgroups',
  },
  'rebus|*': { goal: 'classes', tags: ['canvas'], keywords: 'segmentation heterogeneity pls' },
  'pathmox|*': { goal: 'classes', tags: ['canvas'], keywords: 'segmentation tree pls' },
  'fimix|*': {
    goal: 'classes',
    tags: ['canvas'],
    keywords: 'segmentation unobserved heterogeneity pls finite mixture',
  },
  'pos|*': { goal: 'classes', tags: ['canvas'], keywords: 'segmentation prediction oriented pls' },
  'semtree|*': {
    goal: 'classes',
    tags: ['canvas'],
    keywords: 'sem trees forest heterogeneity covariates',
  },

  // networks
  'network|*': {
    goal: 'networks',
    keywords: 'psychological network partial correlations glasso centrality',
  },
  'ega|*': {
    goal: 'networks',
    keywords: 'exploratory graph analysis dimensions communities',
  },

  // conditions
  'nca|*': {
    goal: 'conditions',
    keywords: 'necessary condition analysis ceiling bottleneck',
  },
  'ncadiff|*': { goal: 'conditions', keywords: 'necessary condition compare effect sizes' },
  'qca|*': {
    goal: 'conditions',
    tags: ['nominal'],
    keywords: 'qualitative comparative analysis fuzzy sets sufficiency truth table configurations',
  },

  // pairs
  'twin|*': {
    goal: 'pairs',
    keywords: 'heritability ace ade twins behaviour genetics',
  },
  'apim|*': {
    goal: 'pairs',
    keywords: 'dyadic actor partner couples dyads',
  },

  // combine
  'meta|*': {
    goal: 'combine',
    keywords: 'meta-analysis effect sizes forest plot funnel plot publication bias',
  },
  'metasem|*': {
    goal: 'combine',
    keywords: 'meta-analytic structural equation modelling correlation matrices tssem',
  },

  // plan
  'pwr|*': {
    goal: 'plan',
    tags: ['nodata'],
    keywords: 'power analysis sample size g*power effect size',
  },
  'sempower|*': {
    goal: 'plan',
    tags: ['nodata'],
    keywords: 'power analysis sem sample size rmsea',
  },
  'mc|*': {
    goal: 'plan',
    tags: ['canvas', 'nodata'],
    keywords: 'monte carlo simulation power sample size',
  },
  'minsample|*': {
    goal: 'plan',
    tags: ['nodata'],
    keywords: 'minimum sample size inverse square root pls',
  },
  'ncapower|*': { goal: 'plan', tags: ['nodata'], keywords: 'necessary condition power' },
  'classenum|*': {
    goal: 'plan',
    tags: ['nodata'],
    keywords: 'number of classes simulation blrt bic',
  },

  // report
  'methodstext|*': { goal: 'report', keywords: 'write methods section paragraph latex' },
  'checklist|*': { goal: 'report', keywords: 'reviewer checklist reporting standards jars' },
};

/** One Add-menu entry with its place. */
export interface CatalogEntry {
  key: string;
  t: AnalysisType;
  title: string;
  sub: string;
  options?: (defaults: unknown, ctx?: AnalysisCtx) => unknown;
  goal: GoalId;
  tags: DataTag[];
  keywords: string;
}

export function entryKey(typeId: string, title: string): string {
  return `${typeId}|${title}`;
}

/** The place of one entry (its own, else its analysis's), undefined when it has none. */
export function placeOf(typeId: string, title: string): Place | undefined {
  return PLACES[entryKey(typeId, title)] ?? PLACES[entryKey(typeId, '*')];
}

/** The goals of an analysis's Add-menu entries (an example that opens the analysis's card belongs to them). */
export function goalsOfType(typeId: string): GoalId[] {
  const goals = Object.entries(PLACES)
    .filter(([key]) => key.startsWith(`${typeId}|`))
    .map(([, place]) => place.goal);
  return [...new Set(goals)];
}

/** The keys of PLACES (for the test that every one of them is used). */
export const PLACE_KEYS = Object.keys(PLACES);

/** Every addable entry of these analyses with its goal, tags (with "Uses my model" when it fits the canvas model) and keywords. */
export function catalog(types: AnalysisType[]): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const t of types) {
    if (t.frozen) continue;
    const entries = t.entries ?? [{ title: t.title, sub: t.sub, options: undefined }];
    for (const e of entries) {
      const place = placeOf(t.id, e.title);
      if (!place) continue;
      const tags = new Set(place.tags ?? []);
      if (t.fitsModel === true) tags.add('canvas');
      out.push({
        key: entryKey(t.id, e.title),
        t,
        title: e.title,
        sub: e.sub,
        options: e.options as CatalogEntry['options'],
        goal: place.goal,
        tags: [...tags],
        keywords: place.keywords ?? '',
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- suggestions

export interface Suggestion {
  key: string;
  why: string;
}

/** Repeated measurements: column names with one stem and a number (anx1, anx_2, anx.3…), three or more of them. */
export function repeatedStems(names: string[]): string[] {
  const byStem = new Map<string, number>();
  for (const n of names) {
    const m = /^(.*?[A-Za-z])[_.]?(\d{1,2})$/.exec(n);
    if (m) byStem.set(m[1], (byStem.get(m[1]) ?? 0) + 1);
  }
  return [...byStem].filter(([, k]) => k >= 3).map(([s]) => s);
}

/** A few analyses that fit the open data and model, each with the reason; empty without data. */
export function suggestionsFor(ctx: AnalysisCtx, cardsSoFar: number): Suggestion[] {
  const out: Suggestion[] = [];
  const data = ctx.data;
  if (!data || !ctx.info) return out;
  const raw = data.cols.length > 0;
  const model = ctx.model;
  const hasModel = !!model && model.constructs.length > 0;
  if (hasModel && ctx.settings.method === 'cbsem') {
    out.push({
      key: entryKey('localfit', 'Local fit'),
      why: 'your CB-SEM model: where it fits and where it does not, pair by pair',
    });
    out.push({
      key: entryKey('cbmodels', 'Model comparison (CB-SEM)'),
      why: 'your CB-SEM model against alternatives',
    });
  } else if (hasModel && ctx.settings.method === 'pls') {
    out.push({
      key: entryKey('plspredict', 'PLSpredict'),
      why: 'your PLS model: how well it predicts new cases',
    });
    out.push({
      key: entryKey('cca', 'Confirmatory composite analysis'),
      why: 'your PLS model: the quality of its composites',
    });
  }
  if (raw && cardsSoFar === 0) {
    out.push({
      key: entryKey('explore', 'Descriptives'),
      why: `a first look at the ${data.names.length} variables`,
    });
  }
  if (raw && ctx.info.missingCells > 0) {
    out.push({
      key: entryKey('missingdata', 'Missing data'),
      why: `${ctx.info.missingCells} values are missing: their patterns, and whether they are missing at random`,
    });
  }
  const stems = raw ? repeatedStems(data.names) : [];
  if (stems.length > 0) {
    out.push({
      key: entryKey('growth', 'Latent growth curve'),
      why: `${stems[0]} looks measured on several occasions (${data.names.filter((n) => n.startsWith(stems[0])).length} columns)`,
    });
  }
  return out.slice(0, 5);
}

// ---------------------------------------------------------------- the question flow

export interface Pick {
  key: string;
  why: string;
}

export interface Step {
  question: string;
  help?: string;
  options: { label: string; help?: string; next?: Step; picks?: Pick[] }[];
}

const k = entryKey;

/** "Clustered?" for an outcome type: a multilevel model when cases are grouped, else the ordinary ones. */
function clustered(flat: Pick[], multilevel: Pick[]): Step {
  return {
    question:
      'Are the cases grouped (pupils in schools, patients in hospitals, measurements in persons)?',
    options: [
      { label: 'No, the cases are independent', picks: flat },
      {
        label: 'Yes, they are grouped',
        help: 'cases in one group are more alike than cases in different groups',
        picks: multilevel,
      },
    ],
  };
}

const COMPARE: Step = {
  question: 'What are you comparing?',
  options: [
    {
      label: 'Means of a numeric variable',
      help: 'scores, times, amounts',
      next: {
        question: 'Which groups or occasions?',
        options: [
          {
            label: 'One mean against a fixed value',
            picks: [
              {
                key: k('ttest', 'One-sample t-test'),
                why: 'the standard test; Wilcoxon when skewed',
              },
              { key: k('bttest', 'Bayesian one-sample t-test'), why: 'the same as a Bayes factor' },
            ],
          },
          {
            label: 'Two groups of different people',
            picks: [
              {
                key: k('ttest', 'Independent-samples t-test'),
                why: 'Welch’s test by default; Mann–Whitney when skewed',
              },
              {
                key: k('bttest', 'Bayesian independent-samples t-test'),
                why: 'also evidence for no difference',
              },
            ],
          },
          {
            label: 'Two measurements of the same people',
            help: 'before and after, two conditions',
            picks: [
              { key: k('ttest', 'Paired-samples t-test'), why: 'Wilcoxon signed-rank when skewed' },
              { key: k('bttest', 'Bayesian paired-samples t-test'), why: 'as a Bayes factor' },
            ],
          },
          {
            label: 'Three or more groups of different people',
            picks: [
              {
                key: k('anova', 'ANOVA'),
                why: 'one or more factors, post hoc tests, Welch and Kruskal–Wallis',
              },
              { key: k('anova', 'ANCOVA'), why: 'when you adjust for covariates' },
              {
                key: k('hypmeans', 'Informative hypotheses on group means'),
                why: 'when you expect an order (A > B > C)',
              },
              { key: k('banova', 'Bayesian ANOVA'), why: 'as Bayes factors' },
            ],
          },
          {
            label: 'Three or more measurements of the same people',
            picks: [
              {
                key: k('rmanova', 'Repeated-measures ANOVA'),
                why: 'with sphericity corrections; Friedman when skewed',
              },
              { key: k('brmanova', 'Bayesian repeated-measures ANOVA'), why: 'as Bayes factors' },
              {
                key: k('growth', 'Latent growth curve'),
                why: 'when the occasions are points in time',
              },
            ],
          },
          {
            label: 'Several numeric outcomes at once',
            picks: [{ key: k('manova', 'MANOVA'), why: 'all outcomes in one test' }],
          },
        ],
      },
    },
    {
      label: 'Proportions or counts of categories',
      help: 'yes/no answers, choices, diagnoses',
      next: {
        question: 'Which design?',
        options: [
          {
            label: 'One yes/no variable against a value',
            picks: [
              { key: k('freqtest', 'Binomial test'), why: 'exact test of a proportion' },
              { key: k('bbinomial', 'Bayesian binomial test'), why: 'as a Bayes factor' },
            ],
          },
          {
            label: 'One categorical variable against expected shares',
            picks: [{ key: k('freqtest', 'Multinomial test'), why: 'χ² goodness of fit' }],
          },
          {
            label: 'Two categorical variables (a cross-table)',
            picks: [
              {
                key: k('contingency', 'Contingency table'),
                why: 'χ², Fisher’s exact test, odds ratio',
              },
              { key: k('bcontingency', 'Bayesian contingency table'), why: 'as a Bayes factor' },
            ],
          },
          {
            label: 'The same people answering yes/no several times',
            picks: [
              { key: k('freqtest', 'Cochran’s Q'), why: 'three or more related yes/no measures' },
              { key: k('contingency', 'Contingency table'), why: 'McNemar’s test for two of them' },
            ],
          },
        ],
      },
    },
  ],
};

const RELATE: Step = {
  question: 'Is there an outcome you want to explain or predict?',
  options: [
    {
      label: 'No: how variables go together',
      picks: [
        { key: k('correlation', 'Correlation'), why: 'Pearson, Spearman, Kendall, polychoric' },
        { key: k('pcor', 'Partial correlation'), why: 'controlling for other variables' },
        { key: k('cancorr', 'Canonical correlation'), why: 'between two sets of variables' },
        { key: k('network', 'Network analysis'), why: 'many variables at once, as a network' },
      ],
    },
    {
      label: 'A numeric outcome',
      next: clustered(
        [
          {
            key: k('regression', 'Linear regression'),
            why: 'the standard model, with interactions',
          },
          { key: k('dominance', 'Dominance analysis'), why: 'which predictor matters most' },
          {
            key: k('bregression', 'Bayesian linear regression'),
            why: 'which predictors to include',
          },
          {
            key: k('rsa', 'Polynomial regression (RSA)'),
            why: 'when the fit of two predictors matters',
          },
        ],
        [{ key: k('lmm', 'Multilevel regression'), why: 'random intercepts and slopes' }],
      ),
    },
    {
      label: 'A yes/no outcome',
      next: clustered(
        [
          {
            key: k('regression', 'Logistic regression'),
            why: 'odds ratios and predicted probabilities',
          },
          { key: k('roc', 'ROC analysis'), why: 'how well a score separates the two outcomes' },
        ],
        [{ key: k('glmm', 'Generalized linear mixed model'), why: 'logistic with random effects' }],
      ),
    },
    {
      label: 'A count (0, 1, 2…)',
      next: clustered(
        [
          { key: k('regression', 'Count regression'), why: 'Poisson or negative binomial' },
          {
            key: k('regression', 'Zero-inflated and hurdle count models'),
            why: 'when there are more zeros than expected',
          },
        ],
        [{ key: k('glmm', 'Generalized linear mixed model'), why: 'counts with random effects' }],
      ),
    },
    {
      label: 'Ordered categories',
      help: 'a Likert item, a grade',
      picks: [{ key: k('regression', 'Ordinal regression'), why: 'proportional odds' }],
    },
    {
      label: 'Unordered categories',
      picks: [
        { key: k('regression', 'Multinomial regression'), why: 'the odds of each category' },
        { key: k('discrim', 'Discriminant analysis'), why: 'which variables separate the groups' },
      ],
    },
    {
      label: 'Time until an event',
      picks: [
        { key: k('km', 'Kaplan–Meier survival'), why: 'survival curves and the log-rank test' },
        { key: k('regression', 'Survival analysis'), why: 'Cox regression with predictors' },
      ],
    },
    {
      label: 'A value cut off at a limit',
      help: 'many cases at the floor or ceiling',
      picks: [
        { key: k('regression', 'Censored (tobit) regression'), why: 'for censored outcomes' },
      ],
    },
    {
      label: 'Several outcomes, or a whole path model',
      picks: [
        {
          key: k('psem', 'Piecewise SEM'),
          why: 'a path model of observed variables, equation by equation',
        },
        { key: k('bmvreg', 'Bayesian multivariate regression'), why: 'several outcomes at once' },
      ],
    },
  ],
};

const MEASURE: Step = {
  question: 'What do you want to know about your items or scale?',
  options: [
    {
      label: 'How reliable is my scale?',
      picks: [
        {
          key: k('reliability', 'Scale reliability'),
          why: 'Cronbach’s α, McDonald’s ω, item statistics',
        },
      ],
    },
    {
      label: 'How many dimensions are there?',
      picks: [
        { key: k('efa', 'Exploratory factor analysis'), why: 'factors, with parallel analysis' },
        { key: k('ega', 'Exploratory graph analysis'), why: 'dimensions as network communities' },
        { key: k('efa', 'Principal component analysis'), why: 'to reduce many variables to a few' },
      ],
    },
    {
      label: 'Does my factor structure hold?',
      help: 'draw the factors on the Model tab first (CB-SEM): it fits the CFA',
      picks: [
        { key: k('localfit', 'Local fit'), why: 'where the model misfits' },
        {
          key: k('cbdiscriminant', 'Discriminant validity (CI-CFA)'),
          why: 'whether the factors are distinct',
        },
        { key: k('scoreweights', 'Factor scores'), why: 'scores to use in later analyses' },
      ],
    },
    {
      label: 'Do the items work the same in every group or over time?',
      picks: [
        {
          key: k('guidedinvariance', 'Guided measurement invariance'),
          why: 'step by step across a few groups',
        },
        { key: k('alignment', 'Alignment optimisation'), why: 'across many groups' },
        { key: k('longinvariance', 'Longitudinal invariance'), why: 'across occasions' },
        { key: k('mimicdif', 'DIF by MIMIC'), why: 'item by item, for a covariate' },
      ],
    },
    {
      label: 'How hard or discriminating are my items?',
      picks: [{ key: k('irt', 'Item response theory'), why: 'Rasch, 2PL, graded response' }],
    },
    {
      label: 'Is there common method bias?',
      picks: [
        { key: k('cmb', 'Harman’s single-factor test'), why: 'the common first check' },
        { key: k('methodvariance', 'CFA marker'), why: 'with a marker variable' },
        { key: k('methodvariance', 'Unmeasured method factor (ULMC)'), why: 'without one' },
      ],
    },
    {
      label: 'Do experts find my items relevant?',
      picks: [{ key: k('cvi', 'Content validity index'), why: 'from experts’ relevance ratings' }],
    },
    {
      label: 'Several traits, each measured by several methods',
      picks: [
        { key: k('mtmm', 'Multitrait-multimethod'), why: 'convergent and discriminant validity' },
      ],
    },
  ],
};

const AGREE: Step = {
  question: 'What did the raters give?',
  options: [
    {
      label: 'Categories, by two raters',
      picks: [{ key: k('reliability', 'Cohen’s kappa'), why: 'chance-corrected agreement' }],
    },
    {
      label: 'Categories, by three or more raters',
      picks: [
        { key: k('reliability', 'Fleiss’ kappa'), why: 'the classic one' },
        { key: k('reliability', 'Krippendorff’s alpha'), why: 'also with missing ratings' },
        { key: k('reliability', 'Gwet’s AC1 / AC2'), why: 'when one category dominates' },
      ],
    },
    {
      label: 'Numeric ratings',
      picks: [
        {
          key: k('reliability', 'Intraclass correlation'),
          why: 'the standard for numeric ratings',
        },
        { key: k('reliability', 'Krippendorff’s alpha'), why: 'also with missing ratings' },
      ],
    },
    {
      label: 'Rankings',
      picks: [{ key: k('reliability', 'Kendall’s W'), why: 'concordance of rankings' }],
    },
    {
      label: 'Two measurement methods of the same quantity',
      picks: [{ key: k('reliability', 'Bland–Altman'), why: 'bias and limits of agreement' }],
    },
  ],
};

const TIME: Step = {
  question: 'What do you want to know?',
  options: [
    {
      label: 'The average change, and how people differ in it',
      picks: [
        { key: k('growth', 'Latent growth curve'), why: 'linear, quadratic or free change' },
        { key: k('lcs', 'Latent change score model'), why: 'change from occasion to occasion' },
        {
          key: k('rmanova', 'Repeated-measures ANOVA'),
          why: 'differences between the occasions’ means',
        },
      ],
    },
    {
      label: 'Whether two variables influence each other over time',
      picks: [
        {
          key: k('riclpm', 'Random-intercept cross-lagged panel model'),
          why: 'within-person cross-lagged effects',
        },
        {
          key: k('dpm', 'Dynamic panel model with fixed effects (ML-SEM)'),
          why: 'lagged effects, controlling everything stable',
        },
      ],
    },
    {
      label: 'Whether there are groups with different trajectories',
      picks: [{ key: k('gmm', 'Growth mixture model'), why: 'classes of trajectories' }],
    },
    {
      label: 'Many measurements per person (diary, experience sampling)',
      picks: [
        {
          key: k('dsem', 'Bayesian multilevel / DSEM (Stan)'),
          why: 'dynamic SEM with random effects',
        },
        {
          key: k('tvem', 'Time-varying effect model (TVEM)'),
          why: 'effects that change with time',
        },
      ],
    },
    {
      label: 'One long series (sales per month)',
      picks: [{ key: k('arima', 'ARIMA (time series)'), why: 'Box–Jenkins models and forecasts' }],
    },
    {
      label: 'When an event happens',
      picks: [
        { key: k('km', 'Kaplan–Meier survival'), why: 'survival curves' },
        { key: k('regression', 'Survival analysis'), why: 'Cox regression with predictors' },
      ],
    },
    {
      label: 'Whether my measure means the same at every occasion',
      picks: [{ key: k('longinvariance', 'Longitudinal invariance'), why: 'configural to strict' }],
    },
  ],
};

const CAUSAL: Step = {
  question: 'What is your design?',
  options: [
    {
      label: 'Treated and untreated people, not randomised',
      picks: [
        {
          key: k('match', 'Propensity score matching'),
          why: 'make the groups comparable on the covariates',
        },
      ],
    },
    {
      label: 'Before and after, with a comparison group',
      picks: [
        {
          key: k('did', 'Difference-in-differences'),
          why: 'the standard design for policy changes',
        },
      ],
    },
    {
      label: 'A predictor that may be endogenous, or instruments',
      picks: [{ key: k('endo', 'Endogeneity'), why: '2SLS, Gaussian copula, Heckman' }],
    },
    {
      label: 'How robust is my effect to an unmeasured confounder?',
      picks: [
        {
          key: k('medsens', 'Mediation sensitivity to a confounder (ρ)'),
          why: 'for an indirect (mediated) effect',
        },
        {
          key: k('semsens', 'Sensitivity to an unmeasured confounder (SEM)'),
          why: 'for the paths of an SEM',
        },
      ],
    },
  ],
};

const CLASSES: Step = {
  question: 'What do the subgroups differ in?',
  options: [
    {
      label: 'Their answers to categorical items',
      picks: [
        { key: k('lca', 'Latent class analysis'), why: 'classes of respondents' },
        {
          key: k('classenum', 'Class enumeration Monte Carlo'),
          why: 'how well the number of classes can be found',
        },
      ],
    },
    {
      label: 'Their scores on numeric variables (profiles)',
      picks: [{ key: k('mixture', 'Mixture model'), why: 'latent profile analysis and more' }],
    },
    {
      label: 'Their trajectories over time',
      picks: [{ key: k('gmm', 'Growth mixture model'), why: 'classes of trajectories' }],
    },
    {
      label: 'The paths of my PLS model',
      picks: [
        { key: k('fimix', 'FIMIX-PLS'), why: 'unobserved segments' },
        { key: k('pos', 'PLS-POS'), why: 'segments that predict best' },
        { key: k('pathmox', 'PATHMOX'), why: 'segments by observed categories' },
      ],
    },
    {
      label: 'The parameters of my CB-SEM model, by covariates',
      picks: [{ key: k('semtree', 'SEM trees (semtree)'), why: 'splits the sample on covariates' }],
    },
  ],
};

const MODEL: Step = {
  question: 'What do you want to know about your model?',
  options: [
    {
      label: 'Does it fit?',
      picks: [
        { key: k('localfit', 'Local fit'), why: 'where it misfits, pair by pair' },
        { key: k('bollenstine', 'Bollen–Stine bootstrap'), why: 'the χ² test without normality' },
        { key: k('dynamicfit', 'Dynamic fit cutoffs'), why: 'cutoffs for your model and N' },
      ],
    },
    {
      label: 'Which of several models is better?',
      picks: [
        { key: k('cbmodels', 'Model comparison (CB-SEM)'), why: 'χ² difference, Vuong, AIC/BIC' },
        { key: k('compare', 'Model comparison'), why: 'for PLS models' },
        { key: k('equivalent', 'Equivalent models'), why: 'models that fit exactly as well' },
      ],
    },
    {
      label: 'Where is it wrong, and how can I improve it?',
      picks: [
        { key: k('epcequiv', 'EPC-based misspecification'), why: 'judges each fixed parameter' },
        { key: k('lmwald', 'Multivariate LM and Wald tests'), why: 'what to free or drop' },
        {
          key: k('specsearch', 'Specification search'),
          why: 'every combination of optional arrows',
        },
      ],
    },
    {
      label: 'How well does it predict new cases? (PLS)',
      picks: [
        { key: k('plspredict', 'PLSpredict'), why: 'out-of-sample prediction' },
        { key: k('blindfold', 'Blindfolding (Q²)'), why: 'Stone–Geisser Q²' },
      ],
    },
    {
      label: 'Do the paths differ between groups?',
      picks: [
        { key: k('mga', 'MICOM and multigroup analysis'), why: 'for PLS models' },
        {
          key: k('guidedinvariance', 'Guided measurement invariance'),
          why: 'for CB-SEM, measurement first',
        },
      ],
    },
    {
      label: 'Hypotheses about the parameters (b1 > b2)',
      picks: [
        { key: k('hypotheses', 'Informative hypotheses'), why: 'order-restricted hypotheses' },
        { key: k('cbcompare', 'Parameter comparisons'), why: 'pairwise differences' },
      ],
    },
    {
      label: 'Are my estimates robust to the estimator?',
      picks: [
        {
          key: k('cbsam', 'Structural after measurement'),
          why: 'measurement errors kept out of the paths',
        },
        { key: k('bsem', 'Bayesian SEM (blavaan, INLAvaan)'), why: 'by MCMC' },
        {
          key: k('methodcompare', 'PLS-SEM and CB-SEM compared'),
          why: 'both estimators side by side',
        },
      ],
    },
  ],
};

/** The goals with a question flow of their own; the others list their analyses at once. */
const FLOWS: Partial<Record<GoalId, Step>> = {
  compare: COMPARE,
  relate: RELATE,
  measure: MEASURE,
  agree: AGREE,
  time: TIME,
  causal: CAUSAL,
  classes: CLASSES,
  model: MODEL,
};

/** The first question: the goal; each answer leads to its flow, or to the goal's analyses. */
export function chooserStart(entries: CatalogEntry[]): Step {
  return {
    question: 'What do you want to find out?',
    options: GOALS.map((g) => ({
      label: g.title,
      help: g.question,
      next: FLOWS[g.id],
      picks: FLOWS[g.id]
        ? undefined
        : entries.filter((e) => e.goal === g.id).map((e) => ({ key: e.key, why: e.sub })),
    })),
  };
}

/** Every pick of a flow (for the test that each one exists). */
export function allPicks(step: Step): Pick[] {
  return step.options.flatMap((o) => [...(o.picks ?? []), ...(o.next ? allPicks(o.next) : [])]);
}
