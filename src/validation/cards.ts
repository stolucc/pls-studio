// The correctness evidence of every analysis: each card on the Analyses tab (ANALYSIS_TYPES), each statistically
// distinct mode of a card (`card:mode`: a family, link, estimator or engine), the Model tab's analyses (`model:…`) and
// the built-in TypeScript engine (`builtin:…`). validation/cards.test.ts keeps it complete (every registered card and
// every mode in the cards' own option lists) and its references real; the Validation page lists it ("Analyses").
//
// Evidence is named, not typed in: examples graded against a reference (record.ts against()), validated test files
// (features.ts: their checks in public/validation.json), or plain unit tests against a reference.

import { PACKAGE_CHECKED } from './packageChecked';
import { VERIFIED } from './verified';

/** `key::text`: the checks of a FEATURES test file whose test names contain `text`. */
export type FeatureRef = string;

export interface CardEvidence {
  /** Modes and Model-tab / built-in entries: what they are (a card's own title comes from the registry). */
  title?: string;
  /** Example ids graded against a published or native reference. */
  examples?: string[];
  /** Validated test files (FEATURES keys), optionally narrowed to tests: `rengine/tests::Bland`. */
  features?: FeatureRef[];
  /** Plain unit tests against a reference that are not in the validation record (path from the repository root). */
  unit?: { file: string; reference: string }[];
  /** Computes no statistics: why. */
  none?: string;
  /** A gap: no correctness test yet, and the reference planned for one. */
  todo?: string;
  /** What the evidence covers, or leaves out. */
  note?: string;
  /**
   * The independent verification (begun 2026-12-19): the textbook worked examples or other independently documented
   * results (a published table, another program's printed output) this entry reproduces, each with where it is
   * printed and the test that reproduces it. Agreeing with the R package the app calls, on the same input, is not
   * enough: it repeats the package's conventions and the app's choice of input (the pooled within-group N passed that
   * way and was wrong). Absent: not verified yet. cards.test.ts requires a published check among the entry's evidence.
   */
  verified?: VerifiedBy[];
  /**
   * The weaker status (packageChecked.ts), for entries no textbook or published result covers: the app reproduces the
   * R package's own documented example (its help page or vignette, run directly). Not a verification: it repeats the
   * package's conventions. An entry has this or `verified`, never both.
   */
  packageChecked?: VerifiedBy[];
  /** Approaches textbooks differ on, and which of them the app offers as options. */
  alternatives?: string;
}

/** A textbook or independent result an entry reproduces. */
export interface VerifiedBy {
  /** The source and the place in it: "Bollen (1989), Table 8.2". */
  citation: string;
  /** The test that reproduces it (a path from the repository root). */
  test: string;
  /** The source's DOI (checked against Crossref), linked on the card as https://doi.org/<doi>. */
  doi?: string;
  /** A web address for a source without a DOI (a free book chapter, a software manual). */
  url?: string;
}

/** `modes`: a card whose evidence is that of its modes. */
export type EvidenceClass = 'examples' | 'features' | 'unit' | 'modes' | 'none' | 'todo';

const ex = (...examples: string[]): CardEvidence => ({ examples });
const ft = (...features: FeatureRef[]): CardEvidence => ({ features });

export const CARD_EVIDENCE: Record<string, CardEvidence> = {
  // ---- Cards with no statistics of their own.
  run: { none: 'Runs the Model tab’s estimation (its evidence is under model:…) and logs it.' },
  snapshot: { none: 'A frozen copy of a model run’s results.' },
  methodstext: { none: 'Writes the methods section from the settings: text, no statistics.' },
  checklist: { none: 'A reviewer checklist of what the report contains: text, no statistics.' },

  // ---- Analyses tab.
  methodcompare: {
    examples: ['compare-pls-cb'],
    note: 'PLS column against seminr, CB column against lavaan’s standardised solution (scripts/validation/method_compare.R).',
  },
  parcelallocation: {
    features: ['engine/parcels'],
    note: 'Fit against plain lavaan on the parcels, the spread over allocations against semTools::parcelAllocation (scripts/validation/parcels.R).',
  },
  screen: ft(
    'rengine/screen::distributions',
    'analyses/cards',
    'rengine/textbook::Mahalanobis distances reproduce Tabachnick',
  ),
  explore: {
    examples: ['nortest-toothgrowth'],
    features: [
      'rengine/explore',
      'analyses/charts::density and Q-Q',
      'rengine/nist::univariate',
      'rengine/finneyDistefano::skewness',
    ],
    note: 'Descriptives against psych::describe(type = 2), quantile(type = 7 and 6), shapiro.test, nortest and table() (scripts/validation/explore.R); the density and Q-Q plots against bw.nrd0, the exact Gaussian kernel estimate, qqnorm and qqline (scripts/validation/charts.R).',
  },
  missingdata: { examples: ['mplus-ex11.2', 'misty-airquality-mcar'] },
  chart: {},
  'chart:histogram': {
    title: 'Histogram (bins and counts)',
    examples: ['datasets-faithful-chart'],
    features: ['analyses/charts::histograms as R’s hist()', 'analyses/charts::pretty()'],
    note: 'No textbook or paper prints a histogram’s bins and counts for data we have (searched 2026-12-28): Sturges (1926) gives the rule for the number of bins only. Checked against R’s documented example instead (?hist: hist(islands)) and five more datasets: the “As R’s hist()” bin edges give hist()’s breaks and counts exactly. The default round-width bins, closed on the left, count a value on an edge in the bin above it, so they differ from hist() on faithful.',
  },
  'chart:scatter': {
    title: 'Scatterplot with the least-squares line',
    examples: ['datasets-faithful-scatter'],
    features: ['rengine/anscombe::the scatterplot’s least-squares line'],
  },
  'chart:box': {
    title: 'Box plot (hinges or quartiles, whiskers, outliers)',
    features: ['analyses/charts::box', 'rengine/kline2011::Figure 3.2'],
    note: 'Kline (2011), Figure 3.2: the 64 scores of the stem-and-leaf plot give the printed box with quartiles at (n + 1)p (option added 2026-12-28, R’s type 6). Tukey’s hinges (the default), the whiskers and outliers also against R’s documented example (?boxplot: InsectSprays and OrchardSprays), the type-7 option against quantile(type = 7) on airquality (scripts/validation/charts.R).',
  },
  'chart:bar': {
    title: 'Bar chart (counts per category)',
    features: ['analyses/charts::bar'],
    note: 'Counting needs no published source (searched 2026-12-28: none prints counts for data we have beyond trivial tables). Checked against R’s documented example (?table: warpbreaks’ tension, state.region) and airquality’s months (scripts/validation/charts.R).',
  },
  influence: {
    features: ['rengine/screen::case influence', 'rengine/pekMacCallum2011'],
    note:
      'Exact (refits) and approximate (influence_stat) case influence against semfindr; the exact approach against Pek & ' +
      'MacCallum (2011). The approximate approach has no published example.',
  },
  ttest: { features: ['rengine/nistHandbook::two-sample t-test'] },
  'ttest:independent': {
    title: 'Independent samples (Student, Welch, Mann–Whitney)',
    examples: ['stats-ttest-mtcars', 'effectsize-mtcars', 'toster-sleep'],
    features: [
      'rengine/tests::independent samples',
      'rengine/effects::independent samples',
      'rengine/nistHandbook::two-sample t-test',
      'examples/hollander',
      'examples/howell',
    ],
    note: 'Effect sizes against effectsize, equivalence tests against TOSTER’s t_TOST (scripts/validation/effects.R).',
  },
  'ttest:paired': {
    title: 'Paired samples (and Wilcoxon signed rank)',
    examples: ['stats-ttest-sleep-paired'],
    features: [
      'rengine/tests::paired samples',
      'rengine/effects::paired samples',
      'examples/howell',
      'examples/hollander',
    ],
  },
  'ttest:one': {
    title: 'One sample against a test value',
    examples: ['stats-ttest-sleep-one'],
    features: [
      'rengine/tests::one sample',
      'rengine/effects::one sample',
      'rengine/nistHandbook::one-sample t-test',
      'examples/hollander',
    ],
  },
  'ttest:trimmed': {
    title: 'Trimmed means: Yuen’s tests, the one-sample trimmed-mean t-test (WRS2)',
    features: ['rengine/robust::robust and resampling t-tests', 'rengine/textbook::Wilcox (2012)'],
    note: 'Against WRS2::yuen and yuend; the one-sample test against Wilcox’s trimci formula with WRS2::winvar (scripts/validation/robust.R).',
  },
  'ttest:bootstrap': {
    title: 'Bootstrap intervals of the mean (difference), percentile and BCa (boot)',
    features: ['rengine/robust::robust and resampling t-tests', 'rengine/efronTibshirani'],
  },
  'ttest:permutation': {
    title: 'Permutation tests: two-sample and sign-flip (Monte Carlo with coin, or exact)',
    examples: ['coin-diffusion'],
    features: [
      'rengine/robust::robust and resampling t-tests',
      'rengine/siegelPermutation::Siegel (1956): exact randomization tests',
    ],
    note: 'Monte Carlo against coin with the same seed and against coin’s exact p-values; the exact enumeration against Siegel (1956) and coin’s exact test.',
  },
  anova: {
    examples: ['stats-anova-plantgrowth', 'stats-anova-warpbreaks', 'effectsize-mtcars-anova'],
    features: [
      'rengine/tests::two-way',
      'rengine/tests::one-way',
      'rengine/nist::analysis of variance',
      'rengine/nistHandbook::Levene',
      'rengine/tests::ANCOVA',
      'rengine/effects::ANOVA',
      'rengine/nonparametric::Dunn',
      'rengine/tabachnick::chapter 6',
      'examples/hollander',
    ],
    note: 'Dunn’s test after Kruskal–Wallis against dunn.test (scripts/validation/nonparametric.R).',
  },
  'anova:trimmed': {
    title: 'Robust one- and two-way ANOVA on trimmed means (WRS2 t1way, t2way)',
    examples: ['wrs2-viagra'],
    features: ['rengine/robust::robust and permutation ANOVA', 'rengine/textbook::Wilcox (2012)'],
  },
  'anova:permutation': {
    title: 'k-sample permutation test (coin::oneway_test)',
    features: [
      'rengine/robust::permutation',
      'rengine/manly::Example 7.1: one-factor ANOVA, Levene and the randomization test of F',
    ],
    note: 'Good (2005), Permutation, Parametric and Bootstrap Tests, 3rd ed., works no k-sample F example to a result (checked 2026-12-25). coin’s k-sample statistic is a monotone function of F (the total sum of squares is the same in every permutation), so its permutation p is the F test’s.',
  },
  'anova:emmeans': {
    title: 'Estimated marginal means, post hoc tests, simple effects and contrasts (emmeans)',
    examples: ['emmeans-warpbreaks'],
    features: ['rengine/emm::marginal means after ANOVA', 'examples/howell'],
    note: 'Against emmeans on lm fits and emmeans::joint_tests (scripts/validation/emm.R).',
  },
  'anova:gameshowell': {
    title: 'Games–Howell comparisons',
    features: ['rengine/emm::Games–Howell', 'rengine/emm::Games & Howell (1976)'],
    note: 'Own formula against rstatix::games_howell_test (scripts/validation/emm.R).',
  },
  rmanova: {
    examples: ['stats-rmanova-rounding', 'cardata-rmanova-obrienkaiser'],
    features: [
      'rengine/tests::repeated measures',
      'rengine/nonparametric::Conover',
      'rengine/tabachnick::chapter 8',
      'examples/hollander',
    ],
    note: 'Conover’s test after Friedman against PMCMRplus::frdAllPairsConoverTest (scripts/validation/nonparametric.R).',
  },
  'rmanova:emmeans:univariate': {
    title:
      'Marginal means of repeated measures: the univariate error term (pooled, sphericity assumed)',
    features: ['rengine/tabachnick::univariate error term'],
  },
  'rmanova:emmeans:contrastsBy': {
    title: 'Planned contrasts at each level of another factor (simple contrasts)',
    features: ['rengine/tabachnick::simple contrasts'],
  },
  'rmanova:emmeans:interaction': {
    title: 'Interaction contrasts (one factor’s contrast crossed with another’s)',
    features: ['rengine/tabachnick::interaction contrast'],
  },
  'rmanova:emmeans': {
    title: 'Estimated marginal means of repeated measures (emmeans, multivariate model)',
    features: [
      'rengine/emm::marginal means after repeated measures',
      'rengine/tabachnick::simple contrasts',
    ],
    note: 'Against afex::aov_car with emmeans, afex’s default multivariate model (scripts/validation/emm.R).',
  },
  manova: {
    examples: ['stats-manova-plastic'],
    features: ['rengine/tests::MANOVA', 'rengine/tabachnick::chapter 7'],
  },
  discrim: {
    examples: ['tabachnick-ch9-discrim'],
    features: ['rengine/multivariate::discriminant'],
  },
  cancorr: {
    examples: ['tabachnick-ch12-cancorr'],
    features: ['rengine/multivariate::canonical correlation'],
  },
  loglinear: {
    examples: ['tabachnick-ch16-loglinear'],
    features: ['rengine/multivariate::multiway frequency'],
  },
  arima: {
    examples: ['nist-airline-arima'],
    features: ['rengine/timeseries::NIST'],
  },
  correlation: { features: ['rengine/anscombe::Pearson'] },
  'correlation:bootstrap': {
    title: 'Bootstrap intervals of correlations, percentile and BCa (boot)',
    features: [
      'rengine/robust::bootstrap interval and permutation test of every pair',
      'rengine/efronTibshirani',
    ],
  },
  'correlation:permutation': {
    title: 'Permutation tests of Pearson and Spearman correlations (coin)',
    features: [
      'rengine/robust::bootstrap interval and permutation test of every pair',
      'rengine/manly::Example 8.1: the randomization test of the regression',
    ],
  },
  'correlation:pearson': {
    title: 'Pearson correlations',
    examples: ['stats-correlation-judges'],
    features: [
      'rengine/tests::correlations, every pair',
      'rengine/effects::pearson',
      'rengine/anscombe::Pearson',
    ],
  },
  'correlation:spearman': {
    title: 'Spearman rank correlations',
    features: [
      'rengine/tests::correlations, every pair',
      'rengine/effects::spearman',
      'examples/hollander',
    ],
  },
  'correlation:kendall': {
    title: 'Kendall’s tau',
    examples: ['stats-correlation-tuna'],
    features: [
      'rengine/tests::correlations, every pair',
      'rengine/effects::kendall',
      'examples/hollander',
    ],
  },
  'correlation:polychoric': {
    title: 'Polychoric correlations',
    features: ['rengine/correlationPolychoric', 'rengine/finneyDistefano::polychoric'],
  },
  contingency: {
    examples: ['stats-contingency-party', 'stats-contingency-job', 'stats-mcnemar-performance'],
    features: [
      'rengine/tests::contingency tables',
      'rengine/agresti::independence',
      'rengine/effects::Cramér',
      'rengine/nonparametric::McNemar',
      'rengine/nonparametric::Bowker',
    ],
  },
  freqtest: {
    examples: ['stats-binomial-mendel'],
    features: ['examples/hollander'],
  },
  'freqtest:binomial': {
    title: 'Binomial test',
    examples: ['stats-binomial-mendel'],
    features: ['rengine/tests::binomial and multinomial', 'examples/hollander'],
  },
  'freqtest:multinomial': {
    title: 'Multinomial goodness of fit',
    examples: ['stats-multinomial'],
    features: ['rengine/tests::binomial and multinomial', 'examples/howell'],
  },
  'freqtest:cochran': {
    title: 'Cochran’s Q with pairwise McNemar tests',
    features: ['rengine/nonparametric::Cochran', 'examples/hollander'],
    note: 'Q against DescTools::CochranQTest; the pairs against mcnemar.test and binom.test (scripts/validation/nonparametric.R).',
  },
  reliability: {},
  'reliability:scale': {
    title: 'Scale reliability (alpha, omega, glb)',
    examples: ['psych-alpha-neuroticism'],
    features: [
      'rengine/tests::scale reliability',
      'rengine/agreement::scale reliability',
      'examples/raykov2006',
      'rengine/pfadt2022',
    ],
    note: 'The standard errors of measurement: rengine/agreement (scripts/validation/agreement.R).',
  },
  'reliability:icc': {
    title: 'Intraclass correlations',
    examples: ['psych-icc-shroutfleiss'],
    features: ['rengine/tests::intraclass', 'rengine/agreement::intraclass'],
  },
  'reliability:kappa': {
    title: 'Cohen’s kappa',
    examples: ['psych-kappa-cohen', 'psych-kappa-cohen-nonsymmetric'],
    features: ['rengine/tests::intraclass', 'rengine/textbook::Cohen’s kappa of the documented'],
  },
  'reliability:scale:bayes': {
    title: 'Bayesian scale reliability: α, λ2, ω, glb with credible intervals (Bayesrel)',
    examples: ['bayesrel-asrm'],
    features: ['rengine/tests::Bayesian with the glb', 'rengine/pfadt2022'],
    note: 'Bayesrel::strel with the same seed (scripts/validation/bayesrel.R).',
  },
  'reliability:fleiss': {
    title: 'Fleiss’ kappa and Conger’s exact kappa (irr)',
    examples: ['irr-fleiss-diagnoses'],
    features: ['rengine/agreement::Fleiss', 'rengine/textbook::Fleiss’ kappa of the documented'],
  },
  'reliability:kripp': {
    title: 'Krippendorff’s alpha with a bootstrap interval (irr)',
    examples: ['irr-kripp-alpha'],
    features: ['rengine/agreement::Krippendorff', 'examples/krippendorff'],
    note: 'The bootstrap over the units against a loop written in desktop R with the same seed.',
  },
  'reliability:gwet': {
    title: 'Gwet’s AC1 / AC2 (irrCAC)',
    examples: ['irrcac-gwet-raw4raters'],
    features: ['rengine/agreement::Gwet', 'rengine/agreement::Gwet (2008)'],
  },
  'reliability:gwet:conger': {
    title: 'Cohen’s / Conger’s κ with Gwet’s standard error (irrCAC)',
    features: ['rengine/agreement::Gwet (2008)'],
  },
  'reliability:gwet:fleiss': {
    title: 'Scott’s π / Fleiss’ κ with Gwet’s standard error (irrCAC)',
    features: ['rengine/agreement::Gwet (2008)'],
  },
  'reliability:gwet:bp': {
    title: 'Brennan–Prediger coefficient (G-index, irrCAC)',
    features: ['rengine/agreement::Gwet (2008)'],
  },
  'reliability:gwet:variance:n': {
    title: 'Gwet’s variance with n (two-rater form, Gwet 2008 eqs. 43–46)',
    features: ['rengine/agreement::Gwet (2008)'],
  },
  'reliability:kendallw': {
    title: 'Kendall’s W, with the correction for ties (irr)',
    examples: ['irr-kendall-anxiety'],
    features: ['rengine/agreement::Kendall', 'examples/hollander::Kendall’s W'],
  },
  'reliability:blandaltman': {
    title: 'Bland–Altman limits of agreement',
    features: ['rengine/tests::Bland', 'rengine/textbook::Bland–Altman limits at 2 SD'],
  },
  bttest: { features: ['rengine/wagenmakers2018::kitchen rolls'] },
  'bttest:independent': {
    title: 'Bayesian independent-samples t-test',
    examples: ['bayesfactor-chickwts'],
    features: ['rengine/bayes::independent samples', 'rengine/wagenmakers2018::kitchen rolls'],
  },
  'bttest:paired': {
    title: 'Bayesian paired-samples t-test',
    examples: ['bayesfactor-sleep-paired'],
    features: ['rengine/bayes::paired', 'rengine/bayes::Rouder et al. (2009)'],
  },
  'bttest:one': {
    title: 'Bayesian one-sample t-test',
    examples: ['bayesfactor-sleep-onesided'],
    features: ['rengine/bayes::one sample', 'rengine/bayes::Rouder et al. (2009)'],
  },
  'bttest:prior:normal': {
    title: 'Bayesian t-test with a normal prior on δ (scaled information)',
    features: ['rengine/bayes::normal (unit-information) prior'],
  },
  banova: {
    examples: ['bayesfactor-toothgrowth', 'bayesfactor-toothgrowth-ancova'],
    features: [
      'rengine/bayes::ANOVA',
      'rengine/bayes::ANCOVA',
      'rengine/wagenmakers2018::pain thresholds',
      'rengine/wagenmakers2018::singers',
    ],
  },
  brmanova: {
    examples: ['bayesfactor-sleep-rm', 'bayesfactor-puzzles-rm'],
    features: ['rengine/bayes::repeated-measures', 'rengine/wagenmakers2018::arthropods'],
  },
  bregression: {
    examples: ['bayesfactor-attitude'],
    features: ['rengine/bayes::linear regression', 'rengine/bayes::Rouder & Morey (2012)'],
  },
  bcorrelation: ft(
    'rengine/bayes::Pearson correlations',
    'rengine/bayes::correlationBF',
    'rengine/wagenmakers2018::presidents',
  ),
  'bcorrelation:prior:jzs': {
    title: 'Bayesian correlation, JZS prior on the slope (Wetzels & Wagenmakers 2012)',
    features: ['rengine/bayes::Wetzels & Wagenmakers (2012)'],
  },
  'bcorrelation:partial': {
    title: 'Bayesian partial correlation (JZS)',
    features: ['rengine/bayes::Wetzels & Wagenmakers (2012)'],
  },
  bcontingency: {
    examples: ['bayesfactor-racedolls'],
    features: [
      'rengine/bayes::contingency tables',
      'rengine/bayes::Gûnel & Dickey (1974)',
      'rengine/bayes::pledgers and condom use',
    ],
  },
  bbinomial: {
    examples: ['stats-peas-binomial', 'bayesfactor-peas-proportion', 'bayesfactor-proportion'],
    features: ['rengine/bayes::binomial', 'rengine/bayes::Lee & Wagenmakers (2013)'],
  },
  regression: {
    features: ['rengine/regression::HC0'],
    note: 'Robust (HC0, HC3) and cluster standard errors against sandwich; each family below.',
  },
  'regression:commonality': {
    title: 'Commonality analysis of a linear regression (unique and common parts of R²)',
    examples: ['tabachnick-ch5-commonality'],
  },
  'regression:collinearity': {
    title:
      'Collinearity diagnostics of a linear regression (condition indices, variance proportions)',
    examples: ['tabachnick-ch4-collinearity'],
  },
  'regression:bootstrap': {
    title:
      'Bootstrap intervals of linear regression coefficients (boot, cases or residuals resampled)',
    features: [
      'rengine/robust::bootstrap intervals of the coefficients',
      'rengine/efronTibshirani::chapter 9',
    ],
  },
  'regression:gaussian': {
    title: 'Linear (OLS)',
    examples: [
      'tabachnick-ch5-regression',
      'datasets-attitude',
      'datasets-swiss',
      'cardata-duncan',
      'cardata-prestige',
      'mplus-ex3.1',
      'mplus-ex3.9',
      'mplus-ex6.23',
      'mplus-ex6.24',
    ],
    features: [
      'rengine/regression::Durbin',
      'rengine/regression::hierarchical',
      'rengine/nist::Longley',
      'rengine/anscombe::simple regression',
    ],
    note: 'mplus-ex3.9: random slope (TYPE = RANDOM). Durbin–Watson: lmtest::dwtest (scripts/validation/durbin_watson.R). Hierarchical blocks (R² change, F change), standardised β, part and partial correlations, tolerance and case diagnostics: lm, ppcor, car::vif and influence.measures on ?swiss (scripts/validation/regression_extras.R).',
  },
  'regression:binomial': {
    title: 'Logistic (logit link)',
    examples: ['datasets-infert', 'mass-birthwt', 'mplus-ex3.5', 'mplus-ex6.19'],
    features: ['rengine/tabachnick::chapter 10'],
  },
  'regression:binomial:probit': {
    title: 'Binomial, probit link',
    examples: ['mass-menarche'],
    features: ['rengine/textbook::Example 75.1'],
  },
  'regression:binomial:cloglog': {
    title: 'Binomial, complementary log-log link',
    features: ['rengine/regression::cloglog', 'rengine/textbook::Example 39.11'],
    note: 'glm(binomial("cloglog")) on ?menarche (scripts/validation/regression_links.R).',
  },
  'regression:poisson': {
    title: 'Poisson',
    examples: ['stats-dobson', 'faraway-gala', 'mplus-ex3.7', 'mplus-ex3.8part1', 'mplus-ex7.25'],
    note: 'mplus-ex3.8part1, ex7.25: the zero-inflated Poisson as Mplus writes it.',
  },
  'regression:negbin': {
    title: 'Negative binomial',
    examples: ['mass-quine', 'mplus-ex3.8part2'],
  },
  'regression:negbin:nb1': {
    title: 'Negative binomial, the NB1 variance function (1 + α)μ, by maximum likelihood',
    features: ['rengine/cameronTrivedi2013::NB1 by maximum likelihood'],
  },
  'regression:gamma': {
    title: 'Gamma',
    examples: ['stats-clotting'],
    features: ['rengine/textbook::PROC GENMOD (life data)', 'rengine/mccullagh1989::Table 8.3'],
  },
  'regression:gamma:log': {
    title: 'Gamma, log link',
    features: [
      'rengine/regression::on ?glm’s clotting times',
      'rengine/textbook::PROC GENMOD (life data)',
    ],
    note: 'glm(Gamma(link = "log")) on ?glm’s clotting times (scripts/validation/regression_links.R).',
  },
  'regression:gamma:identity': {
    title: 'Gamma, identity link',
    features: [
      'rengine/regression::on ?glm’s clotting times',
      'rengine/mccullagh1989::the identity is preferred',
    ],
    note: 'glm(Gamma(link = "identity")) on ?glm’s clotting times (scripts/validation/regression_links.R).',
  },
  'regression:gamma:dispersion:ml': {
    title: 'Gamma, the dispersion by maximum likelihood (as SAS PROC GENMOD)',
    features: ['rengine/textbook::PROC GENMOD (life data)'],
  },
  'regression:gamma:dispersion:deviance': {
    title: 'Gamma, the dispersion from the deviance (deviance / df, SAS’s SCALE=DEVIANCE)',
    features: ['rengine/mccullagh1989::with the dispersion from the deviance'],
  },
  'regression:ordinal': {
    title: 'Ordinal (proportional odds, logit)',
    examples: ['mass-housing'],
    features: ['rengine/textbook::Example 72.3', 'rengine/agresti2010'],
  },
  'regression:ordinal:profile': {
    title: 'Ordinal, profile-likelihood intervals of the coefficients',
    features: ['rengine/agresti2010'],
  },
  'regression:ordinal:termLR': {
    title: 'Ordinal, likelihood-ratio test of each term',
    features: ['rengine/agresti2010'],
  },
  'regression:ordinal:equalSlopes': {
    title: 'Ordinal, score test of equal slopes (proportional odds)',
    features: ['rengine/agresti2010', 'rengine/textbook::Example 72.3'],
  },
  'regression:ordinal:probit': {
    title: 'Ordinal, probit link',
    features: ['rengine/regression::ordinal', 'rengine/textbook::Example 74.2'],
    note: 'MASS::polr(method = "probit") on ?housing (scripts/validation/regression_links.R).',
  },
  'regression:ordinal:cloglog': {
    title: 'Ordinal, complementary log-log link',
    features: ['rengine/regression::ordinal', 'rengine/christensenClm'],
    note: 'MASS::polr(method = "cloglog") on ?housing (scripts/validation/regression_links.R).',
  },
  'regression:multinomial': {
    title: 'Multinomial logistic',
    examples: ['nnet-birthwt', 'mplus-ex3.6'],
  },
  'regression:censored': {
    title: 'Censored (tobit), also censored-inflated',
    examples: ['mplus-ex3.2', 'mplus-ex3.3', 'mplus-ex3.15'],
    features: ['rengine/regression::from above'],
  },
  'regression:survival': {
    title: 'Survival: Cox, piecewise exponential',
    examples: ['mplus-ex6.20', 'mplus-ex6.21', 'mplus-ex7.30'],
    features: ['rengine/tabachnick::Table 11.6', 'rengine/tabachnick::Efron ties'],
  },
  'regression:zeroinfl': {
    title: 'Zero-inflated Poisson / negative binomial (pscl)',
    examples: ['pscl-zinb'],
    features: ['rengine/regression::pscl', 'rengine/textbook::COUNTREG'],
  },
  'regression:hurdle': {
    title: 'Hurdle Poisson / negative binomial (pscl)',
    examples: ['pscl-hurdle'],
    features: ['rengine/regression::pscl', 'rengine/textbook::Zeileis'],
  },
  'regression:quasi': {
    title: 'Quasi-likelihood (quasipoisson, quasibinomial)',
    features: ['rengine/textbook::Zeileis'],
  },
  dominance: {
    examples: ['swiss-dominance'],
    features: ['rengine/dominance::Azen & Budescu (2003)'],
    note: 'General, conditional and complete dominance against domir 1.3.0 and relaimpo’s LMG, and the fungible weights’ ranges against fungible::fungible, in desktop R (scripts/validation/dominance.R).',
  },
  maihda: {
    examples: ['evans2024-maihda'],
    note: 'Both outcomes against lme4 fitted to the 33,000 people directly in desktop R (scripts/validation/maihda.R), and against Evans, Leckie, Subramanian, Bell & Merlo’s (2024) Tables 2–4 (Stata mixed and melogit) to the printed decimals.',
  },
  pcor: {
    examples: ['ppcor-help'],
    features: ['rengine/textbook::Kim (2015)', 'rengine/textbook::Keith’s Appendix C'],
    note: 'Partial and semi-partial correlations against ppcor in desktop R (scripts/validation/regression_extras.R).',
  },
  'pcor:pearson': {
    title: 'Pearson partial correlations',
    features: ['rengine/pcor::pearson', 'rengine/textbook::Keith’s Appendix C'],
  },
  'pcor:spearman': {
    title: 'Spearman partial correlations',
    features: ['rengine/pcor::spearman', 'rengine/textbook::Kim (2015)'],
  },
  'pcor:kendall': {
    title: 'Kendall partial correlations',
    features: ['rengine/pcor::kendall', 'examples/hollander::partial rank'],
  },
  pwr: {
    examples: ['pwr-cohen'],
    features: ['rengine/cohenPower'],
    note: 'A priori N, achieved power and sensitivity against pwr in desktop R (scripts/validation/pwr.R).',
  },
  'pwr:t1': {
    title: 't-test, one sample (pwr.t.test)',
    features: ['rengine/pwr::t1_', 'rengine/cohenPower::one sample'],
  },
  'pwr:t2': {
    title: 't-test, two independent samples (pwr.t.test)',
    features: ['rengine/pwr::t2_', 'rengine/cohenPower::Mean difference'],
  },
  'pwr:paired': {
    title: 't-test, paired (pwr.t.test)',
    features: ['rengine/pwr::paired_', 'rengine/cohenPower::matched pairs'],
  },
  'pwr:anova': {
    title: 'One-way ANOVA (pwr.anova.test)',
    features: ['rengine/pwr::anova_', 'rengine/cohenPower::One-way ANOVA'],
  },
  'pwr:p1': {
    title: 'One proportion (pwr.p.test)',
    features: ['rengine/pwr::p1_', 'rengine/cohenPower::sign test'],
  },
  'pwr:p2': {
    title: 'Two proportions (pwr.2p.test)',
    features: ['rengine/pwr::p2_', 'rengine/cohenPower::Difference of proportions'],
  },
  'pwr:r': {
    title: 'Correlation (pwr.r.test)',
    features: ['rengine/pwr::r_', 'rengine/cohenPower::Significance of r'],
  },
  'pwr:q': {
    title: 'Two independent correlations, Cohen’s q (Fisher’s z, normal theory)',
    features: [
      'rengine/cohenPower::independent rs',
      'rengine/cohenPower::two independent correlations',
    ],
  },
  'pwr:chisq': {
    title: 'Chi-square test (pwr.chisq.test)',
    features: ['rengine/pwr::chisq_', 'rengine/cohenPower::χ² with'],
  },
  'pwr:f2': {
    title: 'Multiple regression, f² (pwr.f2.test)',
    features: ['rengine/pwr::f2_', 'rengine/cohenPower::Multiple R'],
  },
  km: {
    examples: ['survival-aml'],
    features: ['rengine/km', 'rengine/tabachnick::Table 11.5'],
    note: 'Curves, intervals (log, log-log, plain), medians, risk tables, log-rank and Peto tests against survfit and survdiff in desktop R (scripts/validation/survival_km.R).',
  },
  customml: {},
  'customml:normal': {
    title: 'Normal likelihood',
    examples: ['stats-customml-cars', 'mplus-ex5.23'],
  },
  'customml:nominal': {
    title: 'Nominal (multinomial logit) likelihood',
    examples: ['mplus-ex3.10', 'mplus-ex7.28'],
  },
  'customml:probit': { title: 'Probit likelihood', examples: ['mplus-ex7.28'] },
  bmvreg: ex('stats-bmvreg-mtcars', 'mplus-ex6.25'),
  did: {
    features: ['rengine/cardKrueger1994::Card & Krueger (1994)'],
  },
  'did:twfe': {
    title: 'Two-way fixed effects, event study (fixest)',
    features: [
      'rengine/did::two-way fixed effects',
      'rengine/cardKrueger1994::Card & Krueger (1994)',
    ],
  },
  'did:staggered': {
    title: 'Staggered adoption (Callaway & Sant’Anna, did)',
    examples: ['did-mpdta', 'cs2021-minwage'],
    features: ['rengine/did::staggered adoption', 'rengine/callawaySantAnna2021'],
  },
  'did:staggered:control:notyettreated': {
    title: 'Staggered adoption: the not-yet-treated as controls',
    features: ['rengine/callawaySantAnna2021::Table SB.2(a)'],
    note: 'Every row of Table SB.2(a) but the calendar-time one, which cannot be right as printed: in 2007 only the never treated are still untreated, so the 2007 calendar effect equals Table 3(a)’s −0.050 (the card gives it); the appendix prints −0.078, and −0.065 for 2006 and overall.',
  },
  'did:staggered:anticipation': {
    title: 'Staggered adoption: periods of treatment anticipation',
    features: ['rengine/callawaySantAnna2021::Table SB.3(a)'],
    note: 'did’s anticipation: each group’s base period moves back that many periods. Every row of Table SB.3(a) but the calendar-time one (printed 2006 −0.056, 2007 −0.079, overall −0.050; did 2.5 gives −0.037, −0.069, −0.043; the group and event-time rows built from the same ATT(g, t) agree, and did’s anticipation handling has changed since: its NEWS).',
  },
  medsens: {
    examples: ['mediation-jobs-medsens', 'mediation-framing-medsens'],
    note: 'Tingley et al. (2014, JSS) section 3.4 on the framing data: a probit outcome (the card fits a probit model for a 0/1 outcome or mediator, as medsens requires), robust SEs, education and gender categorical; the breakpoints (ρ 0.3 and the R² products .09 and .0493 in both arms) as printed, the simulated ACMEs within simulation error, and the whole curves exactly against desktop mediation with the card’s calls. Imai, Keele & Tingley (2010) on JOBS II print ρ .165/.245, but mediation’s jobs data (N = 899) give −.18/−.28 (different coding and covariates), so that paper is not used.',
  },
  efa: {},
  'efa:minres': {
    title: 'Minimum residual factoring (psych)',
    features: ['rengine/efa::minres', 'rengine/textbook'],
  },
  'efa:ml': {
    title: 'Maximum likelihood factoring (psych)',
    features: ['rengine/efa::ML + varimax', 'examples/brownEfa'],
  },
  'efa:matrix': {
    title: 'EFA of a correlation or covariance matrix with its N (psych and lavaan)',
    features: ['examples/brownEfa'],
  },
  'efa:pa': {
    title: 'Principal axis factoring (psych)',
    examples: ['tabachnick-ch13-factor'],
    features: ['rengine/efa::principal axis'],
    note: 'psych::fa(fm = "pa") on bfi (scripts/validation/efa_pa.R).',
  },
  'efa:lavaan': {
    title: 'EFA by lavaan (ML, WLSMV; Mplus-style)',
    examples: ['mplus-ex4.1part1', 'mplus-ex4.2', 'mplus-ex4.7'],
  },
  'efa:pca': {
    title: 'Principal components (psych)',
    features: ['rengine/efa::Harman.5', 'rengine/textbook::Example 34.1'],
  },
  'efa:sas': {
    title: 'Principal axis, varimax and promax iterated and rotated as SAS and SPSS',
    examples: ['tabachnick-ch13-factor'],
    features: ['rengine/tabachnickFactor'],
    note: 'Communalities iterated until the largest change is below .001, varimax to convergence, promax with the target SAS and SPSS form (varimax loadings scaled to unit row length; psych’s and stats::promax’s are unscaled) and a chosen power; against Tabachnick & Fidell’s SAS FACTOR output (Tables 13.12, 13.14, 13.15, 13.16) and Wolff & Preising’s SPSS solution (Table 2).',
  },
  'efa:congruence': {
    title: 'Tucker’s congruence with a second solution (psych::factor.congruence)',
    features: ['rengine/efa::Tucker congruence'],
    note: 'bfi, minres + oblimin against ML + varimax (scripts/validation/efa_congruence.R). Its reading (|φ| ≥ .95 equal, .85–.94 fair similarity) is Lorenzo-Seva & ten Berge’s (2006), checked against the paper; the paper prints no loadings to recompute a coefficient from.',
  },
  'efa:schmid': {
    title: 'Second-order factor by the Schmid–Leiman transformation, ω hierarchical (psych::omega)',
    features: ['rengine/efa::Schmid–Leiman', 'rengine/tabachnickFactor'],
    note: 'bfi, 5 factors, minres + oblimin, against omega() on the raw data (scripts/validation/efa_schmid.R); Wolff & Preising (2005), Tables 3–4, with principal axis and SPSS’s promax (the SAS and SPSS convention). Two rows of their Table 4 do not follow from their own Tables 2–3 (item 3: G1 .653, F3 .303 printed, .647 and .297 implied; item 8: G1 .518 and F1 −.072 printed, .630 and +.072 implied).',
  },
  efa2l: ex('mplus-ex4.5', 'lavaan-efa2l-twolevel'),
  muml: {
    examples: ['byrne-ch12-muml'],
    note: 'Byrne (2012, ch. 12): the printed Mplus MUML output, the book’s own data (examples/cards/muml); a saturated between level against the within model fitted to the pooled within-cluster matrix alone.',
  },
  cmb: {
    examples: ['seminr-corprep-cmb'],
    features: ['rengine/tabachnickFactor::Harman'],
  },
  'cmb:harman': {
    title: 'Harman’s single-factor test',
    examples: ['seminr-corprep-cmb'],
    features: ['rengine/tabachnickFactor::Harman'],
  },
  'cmb:vif': {
    title: 'Full-collinearity VIFs (Kock)',
    examples: ['seminr-corprep-cmb'],
    features: ['rengine/kock2015'],
  },
  methodvariance: {},
  'methodvariance:marker': {
    title: 'Correlational marker (Lindell & Whitney)',
    examples: ['cmv-survey', 'lindell-whitney-marker'],
    features: ['analyses/methodVariance'],
  },
  'methodvariance:cfamarker': {
    title: 'CFA marker (Williams et al.)',
    examples: ['cmv-survey', 'williams-cfa-marker'],
    features: ['analyses/methodVariance'],
  },
  'methodvariance:measured': {
    title: 'Measured method factors (Williams & Anderson)',
    examples: ['williams-anderson-measured'],
  },
  'methodvariance:ulmc': {
    title: 'Unmeasured latent method construct',
    examples: ['cmv-survey'],
  },
  classenum: {
    examples: [
      'nylund2007-lca8-equal',
      'nylund2007-lca8-unequal',
      'nylund2007-lca15',
      'nylund2007-lca10-complex',
      'nylund2007-lpa8',
      'nylund2007-lpa15',
      'nylund2007-lpa10-complex',
      'nylund2007-fma',
      'nylund2007-gmm',
      'bauer-curran2003-normal-invariant',
      'bauer-curran2003-normal-varying',
      'bauer-curran2003-skew1-invariant',
      'bauer-curran2003-skew1-varying',
      'bauer-curran2003-skew15-invariant',
      'bauer-curran2003-skew15-varying',
    ],
    features: ['rengine/mixmc'],
  },
  rmseasmalldf: {
    examples: ['kenny-rmsea-small-df'],
    features: ['engine/rmseaSmallDf'],
  },
  cmvbias: {
    examples: ['siemsen-cmv-bias'],
    features: ['engine/cmvBias'],
  },
  mtmm: {
    examples: ['brown-cluster-a-mtmm', 'green-mood-mtmm', 'eid-sun-mtmm'],
    note: 'Brown (2015, ch. 6) and Eid (2000): the published fits and estimates, the data drawn to have the published matrices exactly (examples/cards/validity).',
  },
  cvi: ex('polit-cvi'),
  scoretest: {
    examples: ['strucchange-gratitude-agegroup'],
    features: ['rengine/wang2014::as printed'],
    note: 'The published example (Wang, Merkle & Zeileis) and strucchange along a continuous covariate (examples/cards/scoretest).',
  },
  alignment: {
    examples: ['sirt-inv4gr-alignment', 'am2014-ess-alignment'],
    features: ['rengine/alignmentSirt', 'rengine/asparouhovMuthen2014'],
    note: 'Two methods: Asparouhov & Muthén’s alignment as Mplus computes it (FIXED and FREE), against the authors’ Mplus output for 26 ESS countries; and sirt’s invariance.alignment, against its help page and against sirt called directly for many groups (sirt’s own default identification runs away there: github.com/alexanderrobitzsch/sirt/issues/30).',
  },
  mnlfa: {
    examples: ['mnlfa-mnlfa01-dif'],
    features: ['rengine/gottfredson2019::the card with item-specific moderators'],
  },
  mnlfacont: {
    examples: ['kolbe2024-ds14-mnlfa'],
    note: 'Kolbe, Molenaar, Jak & Jorgensen’s (2024) steps on DS14: Tables 1 and 2 and the configural–scalar test to the printed decimals, the final model’s 89 estimates, SEs and log-likelihood against their Mplus 7.31 output, and every model against OpenMx in desktop R (scripts/validation/mnlfa_continuous.R).',
  },
  twin: {
    examples: ['openmx-twindata-ace'],
    note: 'The classic Mx answers that OpenMx’s demos hold (BMI: −2 log L, A, C, E and the mean; height and BMI: −2 log L and the standardised Cholesky paths), and every model, nested model and likelihood-based interval against OpenMx in desktop R (scripts/validation/twin_ace.R).',
  },
  lsem: ex('sirt-lsem01-age'),
  dmacs: {
    examples: ['lavaan-hs-dmacs'],
    features: ['rengine/laiDmacs'],
  },
  guidedinvariance: {
    features: ['rengine/brownInvariance'],
  },
  'guidedinvariance:continuous': {
    title: 'Continuous items (ML, MLR)',
    examples: ['lavaan-hs-guided-means', 'beribisky-hancock-rmsead'],
    features: ['rengine/guidedInvariance::continuous items', 'rengine/brownInvariance'],
    note: 'Fit, scaled difference tests, score tests, latent means with Hancock’s d and the N for 80% power, and dMACS against plain lavaan group.equal / group.partial on Holzinger & Swineford by school (scripts/validation/guided_invariance.R); RMSEA_D against lavTestLRT on the population of Beribisky & Hancock (2024) (scripts/validation/rmseaD.R).',
  },
  'guidedinvariance:delta': {
    title: 'Ordinal items, delta parameterization (WLSMV)',
    features: ['rengine/guidedInvariance::ordinal items', 'rengine/svetina2020'],
    note: 'semTools’ own ?measEq.syntax example (datCat), Wu & Estabrook identification: fit, lavTestLRT (satorra.2000), score tests, modification indices and latent means.',
  },
  'guidedinvariance:theta': {
    title: 'Ordinal items, theta parameterization with strict invariance (WLSMV)',
    features: ['rengine/guidedInvariance::ordinal items'],
    note: 'Mplus ex. 5.17 (two groups, theta parameterization) reproduces as a single fit, not the card’s sequence of invariance models; Svetina et al. (2020) print delta only (searched 2026-12-28).',
  },
  'guidedinvariance:binary': {
    title: 'Binary items (scale held at 1 in the scalar model)',
    features: ['rengine/guidedInvariance::binary items'],
    note: 'The scalar model against lavaan’s own categorical group.equal (thresholds, loadings and intercepts equal; scale factors 1). Wu & Estabrook (2016) illustrate with an unpublished simulated sample (checked 2026-12-25).',
  },
  mimicdif: ft(
    'rengine/invariance::DIF by MIMIC',
    'rengine/brown2015mimic::Brown (2015), Table 7.18',
  ),
  irt: {},
  'irt:rasch': {
    title: 'Rasch',
    examples: ['ltm-lsat'],
    features: ['rengine/items::matches ltm', 'rengine/textbook::Rizopoulos (2006)'],
  },
  'irt:twopl': {
    title: '2PL',
    examples: ['mplus-ex5.5part2'],
    features: ['rengine/items::matches ltm', 'rengine/textbook::Rizopoulos (2006)'],
  },
  'irt:grm': {
    title: 'Graded response',
    features: ['rengine/items::matches ltm', 'rengine/textbook::Rizopoulos (2006)'],
  },
  'irt:rasch:fixed': {
    title: 'Rasch with the discrimination held at 1 (the classical Rasch model)',
    features: ['rengine/textbook::Rizopoulos (2006)'],
  },
  'irt:grm:equal': {
    title: 'Graded response with equal discriminations (constrained)',
    features: ['rengine/textbook::Rizopoulos (2006)'],
  },
  'irt:gpcm': { title: 'Generalised partial credit', examples: ['mplus-ex5.5'] },
  'irt:threepl': { title: '3PL', examples: ['mirt-lsat7-3pl', 'mplus-ex5.5part3'] },
  'irt:fourpl': { title: '4PL', examples: ['mplus-ex5.5part4'] },
  'irt:mixture': { title: 'Mixture IRT', examples: ['mplus-ex7.27'] },
  lca: {},
  'lca:lca': {
    title: 'Latent classes, categorical items (poLCA)',
    examples: [
      'polca-carcinoma',
      'polca-values',
      'mplus-ex7.3',
      'mplus-ex7.4',
      'mplus-ex7.5',
      'mplus-ex7.6',
    ],
    features: ['rengine/items::poLCA'],
  },
  'lca:lpa': {
    title: 'Latent profiles, continuous items',
    examples: ['mplus-ex7.9', 'mplus-ex7.10', 'mplus-ex7.22'],
  },
  'lca:lcga': { title: 'Latent class growth', examples: ['mplus-ex8.9', 'mplus-ex8.10'] },
  'lca:mlca': {
    title: 'Multilevel latent classes (glca)',
    examples: ['glca-nyts18-mlca', 'mplus-ex10.7'],
  },
  meta: { ...ex('metafor-bcg'), features: ['rengine/raudenbush'] },
  'meta:measure:GEN': {
    title: 'Effect sizes given with their variances',
    features: ['rengine/meta::three-level model', 'rengine/raudenbush::Table 16.2'],
  },
  'meta:measure:GEN:sei': {
    title: 'Effect sizes given with their standard errors',
    features: ['rengine/meta::standard errors, odds ratios', 'rengine/borenstein::chapter 21'],
  },
  'meta:measure:SMD': {
    title: 'Standardised mean differences (Hedges’ g)',
    features: [
      'rengine/meta::standardised and raw mean differences',
      'rengine/borenstein::standardised',
      'rengine/borenstein::dataset 1, Hedges’ g',
    ],
  },
  'meta:smdvariance:LS2': {
    title: 'Variance of Hedges’ g: J² × variance of d (Borenstein et al.)',
    features: ['rengine/borenstein::dataset 1, Hedges’ g'],
  },
  'meta:measure:MD': {
    title: 'Raw mean differences',
    features: [
      'rengine/meta::standardised and raw mean differences',
      'rengine/borenstein::raw mean',
    ],
  },
  'meta:measure:OR': {
    title: 'Log odds ratios',
    features: [
      'rengine/meta::standard errors, odds ratios',
      'rengine/dersimonian',
      'rengine/borenstein::dataset 2, odds ratios',
    ],
  },
  'meta:measure:RR': {
    title: 'Log risk ratios',
    features: ['rengine/meta::random-effects model of dat.bcg', 'rengine/viechtbauer2007'],
  },
  'meta:measure:RD': {
    title: 'Risk differences',
    features: ['rengine/meta::standard errors, odds ratios', 'rengine/normand'],
  },
  'meta:measure:ZCOR': {
    title: 'Correlations (Fisher’s z, back-transformed to r)',
    features: ['rengine/meta::Fisher’s z', 'rengine/borenstein::dataset 3, correlations'],
  },
  'meta:measure:PLO': {
    title: 'Proportions (logit, back-transformed)',
    features: ['rengine/meta::proportions, logit and raw', 'rengine/stijnen2010'],
  },
  'meta:measure:PR': {
    title: 'Proportions (raw)',
    features: ['rengine/meta::proportions, logit and raw', 'rengine/zhou1999'],
  },
  'meta:weights:n': {
    title: 'Sample-size weights (Zhou et al.’s weighted average)',
    features: ['rengine/zhou1999'],
  },
  'meta:zerocells:none': {
    title: 'No correction for zero cells',
    features: ['rengine/zhou1999'],
  },
  'meta:method:FE': {
    title: 'Equal-effects (fixed-effect) model',
    features: ['rengine/meta::every tau² estimator', 'rengine/raudenbush::fixed-effect'],
  },
  'meta:method:REML': {
    title: 'Random effects, REML',
    features: ['rengine/meta::random-effects model of dat.bcg', 'rengine/raudenbush::REML'],
  },
  'meta:method:ML': {
    title: 'Random effects, ML',
    features: ['rengine/meta::every tau² estimator', 'rengine/viechtbauer2005'],
  },
  'meta:method:DL': {
    title: 'Random effects, DerSimonian–Laird',
    features: [
      'rengine/meta::every tau² estimator',
      'rengine/dersimonian::DerSimonian–Laird',
      'rengine/borenstein::chapter 14',
    ],
  },
  'meta:method:PM': {
    title: 'Random effects, Paule–Mandel',
    features: ['rengine/meta::every tau² estimator', 'rengine/dersimonian::Paule–Mandel'],
  },
  'meta:method:HE': {
    title: 'Random effects, Hedges',
    features: ['rengine/meta::every tau² estimator', 'rengine/dersimonian::Cochran'],
  },
  'meta:method:SJ': {
    title: 'Random effects, Sidik–Jonkman',
    features: [
      'rengine/meta::every tau² estimator',
      'rengine/textbook::Sidik & Jonkman (2005)',
      'rengine/textbook::Sidik & Jonkman (2007)',
    ],
  },
  'meta:pi:riley': {
    title: 'Prediction interval with t on k − 2 df (Higgins et al. 2009; Riley et al. 2011)',
    features: ['rengine/borenstein::chapter 14'],
  },
  'meta:pi:simple': {
    title: 'Prediction interval as the true effects’ range, μ ± z·τ (Raudenbush 2009)',
    features: [
      'rengine/raudenbush::random-effects model by REML',
      'rengine/borenstein::chapter 14',
    ],
    note: 'μ ± 1.96τ from the estimates (metafor predtype "simple"); against Borenstein et al. (2021), chapter 17 (Figure 17.1).',
  },
  'meta:sjstart:HE': {
    title: 'Sidik–Jonkman estimator started from Hedges’ estimate (their MVvc)',
    features: ['rengine/textbook::Sidik & Jonkman (2007)'],
  },
  'meta:method:EB': {
    title: 'Random effects, empirical Bayes',
    features: ['rengine/meta::every tau² estimator', 'rengine/berkey'],
  },
  'meta:method:HS': {
    title: 'Random effects, Hunter–Schmidt',
    features: ['rengine/meta::every tau² estimator', 'rengine/viechtbauer2005'],
  },
  'meta:knha': {
    title: 'Knapp–Hartung adjustment',
    features: [
      'rengine/meta::with and without Knapp–Hartung',
      'rengine/textbook::Knapp & Hartung (2003)',
    ],
  },
  'meta:moderators': {
    title: 'Meta-regression on continuous moderators',
    features: [
      'rengine/meta::meta-regression on ablat and year',
      'rengine/raudenbush::mixed-effects',
    ],
  },
  'meta:categorical': {
    title: 'Categorical moderators (factor dummies)',
    features: ['rengine/meta::categorical moderator', 'rengine/borenstein::chapter 21'],
  },
  'meta:subgroupTau2:separate': {
    title: 'Subgroups, each with its own τ² (Borenstein et al. 2021, ch. 21)',
    features: ['rengine/borenstein::chapter 21'],
  },
  'meta:threelevel': {
    title: 'Three-level model (rma.mv)',
    features: ['rengine/meta::three-level model', 'rengine/textbook::Cheung (2015)'],
  },
  'meta:threelevel:fullse': {
    title: 'Three-level standard errors from the full observed information (metaSEM)',
    features: ['rengine/textbook::Cheung (2015)'],
  },
  'meta:bias': {
    title: 'Publication bias: Egger, rank correlation, trim-and-fill, PET-PEESE',
    features: [
      'rengine/meta::random-effects model of dat.bcg',
      'rengine/textbook::Duval & Tweedie (2000)',
      'rengine/borenstein::chapter 35',
    ],
  },
  'meta:fullse': {
    title: 'Two-level ML with standard errors from the full observed information (metaSEM)',
    features: [
      'rengine/textbook::Cheung (2015): the BCG log odds ratios',
      'rengine/cheung::Cheung (2015): the Meta-analysis card',
    ],
  },
  'meta:ttest': {
    title: 't and F tests on k − p df, standard errors not adjusted',
    features: ['rengine/textbook::Konstantopoulos (2011)'],
    note: 'For three-level models this is what the card’s Knapp–Hartung box ran before 2026-12-22 (metafor’s rma.mv, test = "t"); such saved cards now show it under this name. Konstantopoulos’s (2011) three-level t intervals (SAS, ddfm = bw) are not reproduced.',
  },
  'meta:hetci:SATT': {
    title: 'Satterthwaite intervals of τ² (SAS PROC MIXED)',
    features: ['rengine/textbook::Konstantopoulos (2011)'],
  },
  'meta:hetci:SJ': {
    title: 'Heterogeneity intervals: Sidik & Jonkman’s for their estimator',
    features: ['rengine/textbook::Sidik & Jonkman (2005)'],
  },
  'meta:hetci:PL': {
    title: 'Profile-likelihood intervals of τ² and I²',
    features: ['rengine/cheung::Cheung (2015): the Meta-analysis card'],
  },
  'meta:bias:egger:lm': {
    title: 'Egger’s test as Egger et al. (1997) ran it (weighted regression)',
    features: ['rengine/textbook::Duval & Tweedie (2000)'],
  },
  'meta:bias:trimfill:R0': {
    title: 'Trim-and-fill with the R0 estimator',
    features: ['rengine/textbook::Duval & Tweedie (2000)'],
  },
  'meta:bias:trimfill:Q0': {
    title: 'Trim-and-fill with the Q0 estimator',
    features: ['rengine/textbook::Duval & Tweedie (2000)'],
    note: 'Duval & Tweedie (2000) print only Q0’s count (6) for Example 1, which the card gives; no estimate after filling with Q0. Duval (2005, in Rothstein, Sutton & Borenstein, Publication Bias in Meta-Analysis, ch. 8) restricts the worked examples to L0 and R0 and advises against Q0 (checked 2026-12-30).',
  },
  'meta:influence': {
    title: 'Influence diagnostics and leave-one-out',
    features: ['rengine/meta::random-effects model of dat.bcg', 'rengine/viechtbauerCheung'],
  },
  roc: {
    examples: ['proc-asah'],
    features: ['rengine/textbook::ROC area, DeLong interval and cut-points'],
  },
  'roc:ci:delong': {
    title: 'AUC with DeLong’s interval',
    features: [
      'rengine/roc::ROC curve of s100b',
      'rengine/textbook::ROC area, DeLong interval and cut-points',
    ],
  },
  'roc:ci:hanley': {
    title: 'AUC with Hanley & McNeil’s standard error',
    features: ['rengine/textbook::ROC area, DeLong interval and cut-points'],
  },
  'roc:ci:bootstrap': {
    title: 'AUC with a bootstrap interval',
    features: ['rengine/roc::bootstrap interval', 'rengine/textbook::Stata rocreg'],
  },
  'roc:source:logistic': {
    title: 'Predictor: fitted probabilities of a logistic regression',
    features: ['rengine/roc::logistic regression', 'rengine/hosmerLemeshow2013'],
  },
  'roc:direction': {
    title: 'Low predictor values marking cases (direction)',
    features: [
      'rengine/roc::low values mark cases',
      'rengine/textbook::ROC contrasts (DeLong et al. 1988)',
    ],
  },
  'roc:positive': {
    title: 'The outcome value marking cases chosen',
    features: [
      'rengine/roc::levels reversed',
      'rengine/textbook::ROC contrasts (DeLong et al. 1988)',
    ],
  },
  'roc:cutpoint:youden': {
    title: 'Best cut-point by Youden’s J',
    features: [
      'rengine/roc::Youden cut-point',
      'rengine/textbook::ROC area, DeLong interval and cut-points',
    ],
  },
  'roc:cutpoint:closest.topleft': {
    title: 'Best cut-point closest to the top-left corner',
    features: [
      'rengine/roc::closest to the top-left',
      'rengine/textbook::ROC area, DeLong interval and cut-points',
    ],
  },
  'roc:compare:paired': {
    title: 'DeLong’s paired test of two predictors',
    features: ['rengine/roc::paired test', 'rengine/textbook::ROC contrasts (DeLong et al. 1988)'],
  },
  'roc:compare:groups': {
    title:
      'DeLong’s unpaired test between two groups (p from the normal distribution, the default)',
    features: ['rengine/roc::unpaired test', 'rengine/hanleyMcNeil1983::reproduces the areas'],
    note: 'The statistic D = (AUC1 − AUC2) / √(var1 + var2) with DeLong’s variances, against the normal distribution as Hanley & McNeil (1983) and Stata’s roccomp (χ² = D²). pROC uses a t with Welch-type degrees of freedom (roc:compare:groups:t).',
  },
  'roc:compare:groups:t': {
    title: 'DeLong’s unpaired test between two groups, p from pROC’s t distribution',
    features: ['rengine/roc::unpaired test'],
    note: 'pROC’s own choice (a t with Welch-type degrees of freedom); no published source uses it. Checked against pROC only. Stata’s roccomp gives p .2447 for the Hanley & McNeil CT data, pROC’s t .2460.',
  },
  'roc:compare:bootstrap': {
    title: 'Comparison by the bootstrap test (partial AUCs when chosen)',
    features: ['rengine/roc::bootstrap test of two partial AUCs'],
    note:
      'Not yet independently verified: equals pROC’s roc.test(method = "bootstrap") with the same seed, paired (partial AUCs, ' +
      'specificity 90–100%) and unpaired. Robin et al. (2011) print p = 0.8 for the partial AUCs of WFNS and S100β; pROC ' +
      '1.19.1 gives 0.95, as its partial AUCs differ from the paper’s (see roc:pauc).',
  },
  'roc:compare:venkatraman': {
    title: 'Comparison by Venkatraman’s permutation test of the whole curves',
    features: ['rengine/roc::bootstrap test of two partial AUCs', 'rengine/venkatraman1996'],
    note:
      'Paired: Venkatraman & Begg (1996), Example 4.1, E exact and P within Monte Carlo error. The paper’s P (0.88) counts ' +
      'only permuted statistics above E; pROC also counts ties with E (0.903), the usual convention. Example 4.2 permutes ' +
      'raw scores at eleven chosen ranks, which pROC does not offer. Unpaired: equals pROC with the same seed; Venkatraman ' +
      '(2000) prints no data (a private prostate-therapy set), so no published check yet. Robin et al. (2011) print p = 0.004 for WFNS against S100β; pROC 1.19.1 gives ' +
      '0.012 with 500 permutations and 0.018 with 2,000.',
  },
  'roc:pauc': {
    title: 'Partial AUC',
    features: ['rengine/roc::partial AUCs'],
    note:
      'Not yet independently verified. Robin et al. (2011, BMC Bioinformatics 12:77) print, for aSAH, partial AUCs of WFNS ' +
      'and S100β of 3.1% and 3.0% (specificity 90–100%) and 4.3 and 1.4 (sensitivity 90–100%); pROC 1.19.1, and so the ' +
      'card, gives 3.34%, 3.28%, 4.01 and 1.38 on the same data (2026-12-22): the 2011 pROC computed the partial area ' +
      'differently, and the change is not in pROC’s NEWS. McClish (1989) is the next source.',
  },
  'roc:pauc:empirical': {
    title:
      'Partial AUC by the empirical estimator (Dodd & Pepe 2003; Stata’s rocreg), its bootstrap interval and test',
    features: [
      'rengine/wieand1989::empirical estimator reproduces',
      'rengine/wieand1989::case–control bootstrap',
      'rengine/wieand1989::paired bootstrap test',
    ],
  },
  'roc:pauc:correct': {
    title: 'Partial AUC with McClish’s correction and bootstrap interval',
    features: ['rengine/roc::McClish-corrected', 'rengine/textbook::McClish’s standardization'],
    note:
      'Robin et al. (2011) print WFNS’s corrected partial AUC (specificity 90–100%) as 63.7%: ' +
      'McClish’s formula on their own uncorrected 3.1% gives exactly that, 0.5 (1 + (0.031 − 0.005) / (0.1 − 0.005)), and ' +
      'the card gives 65.0% from pROC 1.19.1’s 3.34% (see roc:pauc). Their bootstrap tests (p = 0.8 and 0.005) and ' +
      'Venkatraman’s test (p = 0.004) are not among the card’s comparisons (DeLong only).',
  },
  psem: {},
  'psem:gaussian': {
    title: 'Normal outcomes (lm)',
    features: [
      'rengine/psem::keeley model',
      'rengine/grace2006::Grace (USGS SEM 05): mediation of stand age by fire severity',
    ],
  },
  'psem:binomial': {
    title: 'Binary outcomes (glm, logit)',
    features: [
      'rengine/psem::binomial glm',
      'rengine/grace2018::Grace et al. (2018): prairie resilience to Chinese tallow, binary outcomes (Table 7)',
    ],
  },
  'psem:poisson': {
    title: 'Count outcomes (glm, Poisson)',
    features: [
      'rengine/psem::Poisson outcome',
      'rengine/lefcheckBook::Lefcheck (online book), section 3.7: Poisson outcomes with a correlated error',
    ],
  },
  'psem:mixed': {
    title: 'Random intercepts (lmer, glmer)',
    features: ['rengine/psem::random intercepts'],
  },
  'psem:mixed:nlme': {
    title: 'Random intercepts by nlme’s lme',
    features: [
      'rengine/shipley2009',
      'rengine/psem::random intercepts per site by nlme',
      'rengine/textbook::Lefcheck (2016)',
    ],
  },
  'psem:phylo': {
    title: 'Phylogenetic correlation (gls, ape::corBrownian)',
    examples: ['ape-corbrownian-primates'],
    features: [
      'rengine/psem::ape’s documented example',
      'rengine/psem::Lefcheck (2016): the Synalpheus shrimps',
    ],
    note: 'Against gls with corBrownian on ape’s primates example and against piecewiseSEM called directly on Lefcheck’s Synalpheus data (local Supporting Information). Not ticked: Lefcheck’s printed Fig. 2b (P = 0.751, 0.80, −0.32) is not reproduced from the posted data and tree (P = 0.739, 0.819, −0.330); his appendix’s call without form = ~Species mismatches the species with today’s ape.',
  },
  'psem:phylo:lambda': {
    title:
      'Phylogenetic correlation with Pagel’s λ (gls, ape::corPagel, maximum likelihood); chosen claim responses',
    features: ['rengine/gonzalezVoyer2014'],
  },
  'psem:standardize:Menard.OE': {
    title: 'Observation-empirical standardisation',
    features: ['rengine/psem::observation-empirical'],
  },
  'lca:aux:ml': {
    title:
      'Three-step auxiliary variables: BCH distal means, ML three-step covariates (Vermunt 2010)',
    features: [
      'rengine/lcaAux::ML three-step',
      'rengine/bakkKuha2018::Bakk & Kuha (2018): the card’s three-step covariate logit on replications of Table 1’s design',
      'rengine/bakkKuha2018::Bakk & Kuha (2018): the card’s BCH distal means on Table 3’s design',
      'rengine/bakkKuha2018gss::Bakk & Kuha (2018), Tables 6-7: three-step covariates of tolerance classes (GSS 1976-77)',
    ],
    note: 'Against StepMix (Python) on poLCA’s election data: D, the BCH class means, the logit; sandwich SEs against numerical derivatives (scripts/validation/lca_aux.py).',
  },
  'lca:aux:bch': {
    title: 'Three-step auxiliary variables: BCH-weighted covariates',
    features: [
      'rengine/lcaAux::BCH-weighted',
      'rengine/bakkKuha2018::Bakk & Kuha (2018): the card’s three-step covariate logit on replications of Table 1’s design',
      'rengine/bakkKuha2018gss::Bakk & Kuha (2018), Tables 6-7: three-step covariates of tolerance classes (GSS 1976-77)',
    ],
  },
  'lca:prior:latentgold': {
    title:
      'Latent classes at the posterior mode under Latent GOLD’s default priors (Bayes constants 1)',
    features: [
      'rengine/bakkKuha2018gss::Bakk & Kuha (2018), Tables 6-7: three-step covariates of tolerance classes (GSS 1976-77)',
    ],
  },
  mixture: {
    examples: [
      'mplus-ex7.1',
      'mplus-ex7.2',
      'mplus-ex7.11',
      'mplus-ex7.12',
      'mplus-ex7.13',
      'mplus-ex7.14',
      'mplus-ex7.15',
      'mplus-ex7.17',
      'mplus-ex7.20',
      'mplus-ex7.21',
      'mplus-ex7.24',
      'mplus-ex7.26',
    ],
  },
  quadml: {},
  'quadml:syntax': {
    title: 'Integration ML from Mplus-style syntax',
    examples: [
      'ltm-quadml-lsat',
      'mplus-ex3.17',
      'mplus-ex5.4',
      'mplus-ex5.7',
      'mplus-ex6.2',
      'mplus-ex6.3',
      'mplus-ex6.16',
      'mplus-ex6.22',
      'mplus-ex11.3',
    ],
  },
  'quadml:model': {
    title: 'Count indicators on the diagram, by integration',
    features: ['rengine/quadmlCount'],
  },
  network: {
    features: ['rengine/fried2018::EBICglasso network equals the published'],
  },
  'network:estimator:EBICglasso': {
    title: 'EBICglasso (regularised partial correlations)',
    features: [
      'rengine/network::EBICglasso',
      'rengine/fried2018::EBICglasso network equals the published',
    ],
  },
  'network:input:matrix': {
    title: 'A correlation or covariance matrix with its N as the data',
    features: [
      'rengine/network::a correlation matrix with its N',
      'rengine/fried2018::EBICglasso network equals the published',
    ],
    note: 'qgraph::EBICglasso(S, n) with bootnet’s defaults (threshold FALSE, 100 lambdas, ratio .01); pcor and cor via qgraph’s graph = "pcor" / "cor", as bootnet computes them from the data’s correlations. Equal to the scores’ own network for each estimator; the stability bootstrap (it resamples cases) and several groups’ matrices are refused.',
  },
  'network:estimator:pcor': {
    title: 'Unregularised partial correlations',
    features: [
      'rengine/network::partial correlations',
      'rengine/edwards2000::partial-correlation network',
    ],
    note: 'bootnet::estimateNetwork(default = "pcor") (scripts/validation/network_modes.R); Edwards (2000), section 3.1.6, MIM’s partial correlations of the mathematics marks.',
  },
  'network:estimator:cor': {
    title: 'Correlation network',
    features: ['rengine/network::correlation network', 'rengine/edwards2000::correlation network'],
    note: 'bootnet::estimateNetwork(default = "cor") (scripts/validation/network_modes.R); Edwards (2000), section 3.1.6, MIM’s correlations of the mathematics marks.',
  },
  'network:cor:cor_auto': {
    title: 'cor_auto correlations (polychoric where ordinal)',
    features: ['rengine/network::EBICglasso'],
  },
  'network:cor:cor': {
    title: 'Pearson correlations',
    features: ['rengine/network::EBICglasso', 'rengine/epskamp2017'],
  },
  'network:cor:spearman': {
    title: 'Spearman correlations',
    features: ['rengine/network::Spearman'],
    note: 'bootnet with corMethod = "spearman" (scripts/validation/network_modes.R).',
  },
  ega: {
    features: ['rengine/christensenGolino2021::EGA (EBICglasso, Walktrap)'],
  },
  'ega:glasso': {
    title: 'EGA with EBICglasso',
    features: [
      'rengine/network::?EGA',
      'rengine/network::bootEGA',
      'rengine/christensenGolino2021::EGA (EBICglasso, Walktrap)',
      'rengine/christensenGolino2021::bootEGA',
    ],
  },
  'ega:input:matrix': {
    title: 'EGA of a correlation or covariance matrix with its N',
    features: ['rengine/christensenGolino2021::EGA (EBICglasso, Walktrap)'],
    note: 'EGAnet::EGA(S, n = N) and the parametric bootEGA (samples drawn from the matrix; resampling cases needs the scores).',
  },
  'ega:TMFG': {
    title: 'EGA with TMFG',
    features: ['rengine/network::TMFG'],
    note: 'EGAnet::EGA(model = "TMFG") (scripts/validation/network_modes.R).',
  },
  bollenstine: {
    examples: ['lavaan-hs-bollenstine', 'bollen-democracy-panel'],
    features: ['rengine/cbExtras::Bollen'],
  },
  cbcompare: {
    examples: ['lavaan-hs-wald'],
    features: ['rengine/cbExtras::pairwise z', 'rengine/arbuckle2014amos::all 120 critical ratios'],
  },
  cbsam: {
    examples: ['lavaan-poldem-sam', 'modsem-oneint-sam'],
    features: ['rengine/rosseelLoh2024::Appendix C'],
  },
  cbcomposites: {
    examples: ['burgoyne-composites'],
    note: 'Henseler, Yu, Schamberger, Hancock & Schuberth (2025), Tables 1 and 2: every estimate, standard error and fit measure against the same specifications in desktop lavaan (scripts/validation/composites.R), and the paper’s printed values.',
  },
  cbiv: {
    examples: ['lavaan-poldem-iv'],
    features: ['rengine/bollen2022miiv::the IV card reproduces'],
    note: 'lavaan’s IV (2SLS, LIML, Fuller) and James-Stein (JS, JSA) estimators, the instruments and Sargan tests, and Browne’s residual test against the same fits in desktop lavaan; the 2SLS estimates against MIIVsem (scripts/validation/lavaanIv.R).',
  },
  scoreweights: {
    examples: ['lavaan-hs-scoreweights'],
    features: ['rengine/cbExtras::factor score weights', 'rengine/scores'],
    note: 'No usable published example (searched 2026-12-28): Grice (2001) prints EFA score coefficients for WISC-III data that are not public. Checked against lavaan’s documented example.',
  },
  localfit: ft(
    'rengine/cbDiag::residual correlations',
    'rengine/cbDiag::Browne',
    'rengine/kline2011::Table 8.3',
  ),
  dsep: {
    examples: ['bollen-union-dsep'],
    note: 'The basis set and each claim’s t test against piecewiseSEM::dSep on the same model in desktop R (scripts/validation/dsep.R). The basis set alone also equals the ones Shipley (2009) prints in Tables 2 and 3 (model/dsep.test.ts; his Table 3 leaves out a sixth claim). Not ticked: no published example prints the single-level tests with data or a covariance matrix to rerun them on (Shipley 2016, Tables 3.3–3.5, prints the p values but not the data).',
  },
  cbdiscriminant: {
    features: ['rengine/cbDiag::the HS factors', 'rengine/cbDiag::Political Democracy'],
    note: 'No published worked example: Rönkkö & Cho (2022), whose CICFA(sys), χ²(sys) and classification the card implements (through semTools::discriminantValidity, which the first author wrote), report simulations and a population illustration only (searched 2026-12-28). Checked against semTools’s documented example.',
  },
  cbmodels: {
    examples: ['nonnest2-hs-vuong'],
    features: [
      'rengine/cbDiag::nonnest2',
      'rengine/cbDiag::a nested pair',
      'rengine/cbDiag::the restricted model on the diagram',
      'rengine/kline2011::Table 8.4',
    ],
  },
  'cbmodels:bollenstine': {
    title: 'Bollen–Stine bootstrap of the χ² difference',
    examples: ['bollen-democracy-panel'],
  },
  epcequiv: {
    features: [
      'rengine/cbDiag::epcEquivFit',
      'rengine/cbDiag::other SESOIs',
      'rengine/saris2009::Table 4',
    ],
    note: 'Saris, Satorra & van der Veld (2009), Table 4: MI, EPC, σ, ncp and power. The card’s SESOI for a covariance is a residual correlation (semTools); the paper’s δ is on the covariance scale, so the test sets the SESOI to that δ.',
  },
  specsearch: ft('rengine/search::every combination', 'rengine/kline2011::specification search'),
  equivalent: ft(
    'rengine/search::six hand-written',
    'rengine/search::triangle',
    'model/hershberger2013',
  ),
  hypotheses: {
    examples: ['restriktor-poldem-gorica', 'bain-sesame-latent'],
    features: ['rengine/hypotheses'],
    note: 'Both methods together in one run: rengine/hypotheses (bain with fraction 2 and the GORICA against the unconstrained hypothesis).',
  },
  'hypotheses:gorica': {
    title: 'GORICA (restriktor::goric)',
    examples: ['restriktor-poldem-gorica'],
    features: ['rengine/hypotheses::GORICA', 'rengine/hypotheses::Altinisik et al. (2021)'],
  },
  'hypotheses:bain': {
    title: 'Bayes factors (bain)',
    examples: ['bain-sesame-latent'],
    features: ['rengine/hypotheses::bain'],
  },
  hypmeans: {
    examples: [],
    features: ['rengine/hypotheses::Hoijtink et al. (2019)'],
    note: 'The tutorial’s Monin data are recreated in the test from the published group sizes, means and SDs (Table 1): bain’s Bayes factors for group means depend on the data only through those.',
  },
  'hypmeans:bain': {
    title: 'Bayes factors (bain)',
    examples: [],
    features: ['rengine/hypotheses::Hoijtink et al. (2019)'],
  },
  'hypmeans:gorica': {
    title: 'GORIC (restriktor::goric)',
    examples: [],
    features: [
      'rengine/hypotheses::the GORIC on the same means',
      'rengine/kuiper2011::Kuiper, Hoijtink & Silvapulle (2011): GORIC of the walking-exercise hypotheses',
    ],
    note: 'Altinisik et al. (2021), Tables 14–16 (PlantGrowth, a range restriction against its complement), is not reproducible with current restriktor: log-likelihoods as printed (−27.741 for −27.739, −26.810), but the range restriction’s penalty is 2.5 where the paper, following the software of the time, treats it like an equality (2.0), so the weights are .517 / .483 for .745 / .255.',
  },
  apim: {
    examples: ['lavaan-apim-commitment'],
    features: [
      'rengine/apim',
      'rengine/textbook::Kenny, Kashy & Cook (2006): distinguishable dyads',
    ],
    note: 'The card’s default (distinguishable dyads, SEM) is verified against Kenny, Kashy & Cook (2006) under apim:distinguishable; dySEM’s scriptAPIM syntax and hand-written lavaan syntax, fitted natively, check the commitment example.',
  },
  'apim:distinguishable': {
    title: 'Distinguishable dyads',
    examples: ['lavaan-apim-commitment'],
    features: [
      'rengine/apim::distinguishable',
      'rengine/textbook::Kenny, Kashy & Cook (2006): distinguishable dyads',
    ],
  },
  'apim:indistinguishable': {
    title: 'Indistinguishable dyads',
    features: [
      'rengine/apim::indistinguishable',
      'rengine/textbook::Kenny, Kashy & Cook (2006): the roommates’ SEM',
    ],
  },
  'apim:mlm': {
    title: 'Indistinguishable dyads, multilevel (compound symmetry, REML, Satterthwaite df)',
    features: ['rengine/apim::multilevel', 'rengine/textbook::Kenny, Kashy & Cook (2006)'],
  },
  'apim:mlm:distinguishable': {
    title:
      'Distinguishable dyads, multilevel (two-intercept model, heterogeneous compound symmetry, REML, Satterthwaite df)',
    features: [
      'rengine/apim::multilevel',
      'rengine/textbook::Kenny, Kashy & Cook (2006): distinguishable dyads',
    ],
  },
  lmwald: ft('rengine/search::LM forward', 'rengine/search::Wald backward', 'rengine/raykov2006lm'),
  regsem: {
    examples: ['lslx-hs-sfa'],
    features: ['rengine/search::lslx'],
    note: 'No usable published example (searched 2026-12-28): Jacobucci, Grimm & McArdle (2016) show the regularised results only as figures, on registration-only HRS data. Checked against lslx’s documented example.',
  },
  dynamicfit: {},
  'dynamicfit:cfaOne': {
    title: 'cfaOne',
    examples: ['dynamic-hs-cfaone'],
    features: ['rengine/mcneishWolf2023'],
  },
  'dynamicfit:cfaHB': {
    title: 'cfaHB',
    examples: ['dynamic-hs-cfahb'],
    features: ['rengine/textbook::McNeish & Wolf (2023)'],
  },
  'dynamicfit:catOne': {
    title: 'catOne',
    examples: ['dynamic-example-catone'],
    features: [
      'rengine/mcneish2023::McNeish (2023): the card’s catOne on replications of Table 1’s design',
    ],
  },
  'dynamicfit:catHB': {
    title: 'catHB',
    examples: ['dynamic-example-cathb'],
    note: 'Not yet independently verified. McNeish (2023), American Psychologist 78(9) (https://dx.doi.org/10.1037/amp0001213), gives no worked example. Its Table 1 checks catOne (dynamicfit:catOne, rerun 2026-12-30); the multi-factor simulation behind catHB is only in its Supplemental Material, which is not on OSF (https://osf.io/2t4zh/). That supplement, or a published example fitted with catHB, is still needed.',
  },
  'dynamicfit:likertOne': {
    title: 'likertOne',
    examples: ['dynamic-example-likertone'],
    note: 'Not yet independently verified. McNeish (2024), Psychological Methods (https://dx.doi.org/10.1037/met0000683), the source of likertOne and likertHB, gives no worked example: its Tables 1–2 are the sensitivity rates of a simulation (code on OSF, https://osf.io/8bt2m/). A published example fitted with likertOne or likertHB is still needed.',
  },
  'dynamicfit:likertHB': {
    title: 'likertHB',
    examples: ['dynamic-example-likerthb'],
    note: 'Not yet independently verified. McNeish (2024), Psychological Methods (https://dx.doi.org/10.1037/met0000683), the source of likertOne and likertHB, gives no worked example: its Tables 1–2 are the sensitivity rates of a simulation (code on OSF, https://osf.io/8bt2m/). A published example fitted with likertOne or likertHB is still needed.',
  },
  'dynamicfit:nnorOne': {
    title: 'nnorOne',
    examples: ['dynamic-example-nnorone'],
    note: 'No published worked example: the dynamic package documents nnorOne with its bundled Example data only; McNeish & Wolf’s papers print cfaOne, cfaHB and DDDFI examples (searched 2026-12-28).',
  },
  'dynamicfit:nnorHB': {
    title: 'nnorHB',
    examples: ['dynamic-example-nnorhb'],
    note: 'No published worked example: the dynamic package documents nnorHB with its bundled Example data only (searched 2026-12-28).',
  },
  'dynamicfit:hier1HB': {
    title: 'hier1HB',
    features: ['rengine/mcneishManapat2024'],
    note: 'At N = 2200 its simulations need 3 to 4 GB, more than R in the browser can use: the card then says to run it in desktop R.',
  },
  'dynamicfit:hier2': {
    title: 'hier2',
    features: ['rengine/mcneishManapat2024'],
    note: 'As hier1HB: large models and samples run in desktop R.',
  },
  'dynamicfit:exactFit': {
    title: 'exactFit',
    examples: ['dynamic-hs-exactfit'],
    note:
      'No published worked example: the dynamic package documents exactFit with the Holzinger–Swineford ' +
      'model and a manual model only, printing no cutoffs (searched 2026-12-28).',
  },
  'dynamicfit:equivTest': {
    title: 'equivTest',
    examples: ['dynamic-hs-equivtest'],
    features: ['rengine/marcoulidesYuan2017'],
  },
  'dynamicfit:DDDFI': {
    title: 'DDDFI',
    examples: ['dynamic-holzinger-dddfi'],
    features: ['rengine/mcneishWolf2024'],
  },
  semsens: ex('semsens-sa-aco'),
  sempower: {
    features: ['rengine/power'],
    examples: ['sempower-apriori', 'hancock-power-planning'],
    note: 'semPower’s help-page examples and semPower.powerLav run natively; the RMSEA equivalence test against dynamic::equivTest (scripts/validation/sempower.R); power for the tests of close and not-close fit against semTools::findRMSEApower, and n_max against Hancock & Feng’s (2026) Table 2 (scripts/validation/rmseaFitNmax.R).',
  },
  metasem: {
    features: ['rengine/cheung::Cheung (2015): Digman97'],
  },
  'metasem:REM': {
    title: 'Random-effects TSSEM',
    features: ['rengine/metasem::random effects', 'rengine/cheung::Cheung (2015): Digman97'],
    note: 'Cheung (2015) ran metaSEM before 1.2, whose random-effects stage 1 took each study’s sampling covariances from its own correlations; the card’s “Sampling covariances” option offers that (acov = "individual") next to metaSEM’s current default (“weighted”), which does not give the printed numbers (Q 1220 for 2381).',
  },
  'metasem:FEM': {
    title: 'Fixed-effects TSSEM',
    features: ['rengine/metasem::fixed effects', 'rengine/cheung::Cheung (2015): Digman97'],
    note: 'Cheung (2015), section 7.5, weighted each study by N − 1, the Wishart likelihood’s count (metaSEM on the OpenMx of its time; current metaSEM weights by N and gives χ² 1505.44 for the printed 1499.73). The card’s “Sample sizes: N − 1 per study (Wishart)” option reproduces the book; RMSEA, its interval and BIC keep the studies’ own N, as the book’s do.',
  },
  semtree: ft('rengine/semtree::grows', 'rengine/semtree::forest'),
  bsem: {},
  'bsem:blavaan': {
    title: 'MCMC (blavaan, Stan; desktop R)',
    examples: ['mplus-ex3.18', 'mplus-ex5.31', 'mplus-ex5.32', 'mplus-ex5.33', 'mplus-ex11.7'],
    note: 'The card’s run recorded in desktop R (bsem.native.test.ts) against the Mplus output, within Monte Carlo error.',
  },
  'bsem:inlavaan': {
    title: 'INLA approximation (INLAvaan)',
    features: ['rengine/inlavaan'],
    note: 'Not yet independently verified. Jamil (2026), Psychometrika (https://dx.doi.org/10.1017/psy.2026.10170), the method’s paper, benchmarks it on Bollen’s Political Democracy model but prints only the mean absolute errors against MCMC by parameter class (Table 2), no posterior summaries per parameter. A published example with them is still needed.',
  },
  plspredict: {
    examples: ['seminr-corprep-predict'],
    features: ['rengine/plsx::PLSpredict'],
    note: 'No reproducible published example (searched 2026-12-28): Shmueli et al. (2019) use survey data that are not public; Hair et al. (2021, ch. 6) print RMSEs inside the range current seminr gives over seeds, but not the seed, and their LM benchmark does not follow their own definition. Checked against seminr’s documented example.',
  },
  blindfold: {
    features: ['rengine/plsx::blindfolding'],
    note:
      'Not yet independently verified. Hair et al. (2017), A Primer on PLS-SEM (2nd ed.), Exhibit 6.18 (SmartPLS 3, corporate ' +
      'reputation extended model, mean replacement, D = 7): cross-validated redundancy Q² COMP .415, LIKE .406, CUSA .280, ' +
      'CUSL .415; the card gives .408, .398, .274, .404 (2026-12-22, desktop R). The Primer describes the same per-column ' +
      'omission pattern and the mean of the remaining data as the trivial prediction; SmartPLS documents no formulas and ' +
      'dropped blindfolding in SmartPLS 4. Closest variants: predicted values left on the round’s standardized scale ' +
      '(.417, .410, .282, .417), or that with 0 as the trivial prediction (.414, .405, .279, .413): neither exact, so ' +
      'the card keeps the Primer’s description.',
  },
  compare: {
    examples: ['seminr-mobi-compare'],
    features: ['rengine/plsx::model comparison', 'rengine/published::model comparison (ch. 6)'],
  },
  mga: {
    examples: ['csem-gender'],
    features: ['rengine/plsx::MICOM', 'rengine/published::reproduces SmartPLS’s MICOM'],
    note: 'Permutation p-values are random and not compared; their deterministic parts are.',
  },
  plsmultilevel: {
    features: ['rengine/plssem'],
    note: 'plssem is desktop-only: recorded by a desktop-R evidence run.',
  },
  cta: {
    examples: ['seminr-corprep-cta'],
    features: ['rengine/cta', 'rengine/published::reproduces SmartPLS’s tetrad values'],
  },
  cca: ft(
    'rengine/plsx::confirmatory composite',
    'rengine/henseler2021cca::confirmatory composite',
  ),
  nonlinear: {
    features: ['engine/nonlinear'],
    note: 'Nonlinear paths against lm() on seminr’s scores (scripts/validation/nonlinear_paths.R); Kock’s causality indices by hand.',
  },
  minsample: ex('seminr-corprep-minsample'),
  rebus: { features: ['rengine/segment::REBUS', 'rengine/sanchez2013::REBUS-PLS'] },
  pathmox: {
    features: ['rengine/pathmox'],
    note:
      'Not yet independently verified. Lamberti, Aluja & Sanchez (2016), ASMB 32(4), the Spanish mobile-phone example ' +
      '(csimobile, N = 87, in the archived R package pathmox 0.2.0): the global model does not reproduce on those data ' +
      '(Expectations R² .197 printed; .203–.204 for every block choice, scheme and scaling), so the tree cannot be ' +
      'checked against it either (2026-12-28).',
  },
  fimix: {
    features: ['rengine/fimix', 'rengine/published::one-segment FIMIX-PLS'],
  },
  pos: {
    examples: ['plspm-pos'],
    features: ['rengine/pos'],
    note:
      'No reference package exists: recovery of simulated segments. Not reproducible from a published source: ' +
      'Hair, Sarstedt, Ringle & Gudergan (2018), Advanced Issues in PLS-SEM, chapter 5 (SmartPLS 3, the extended ' +
      'corporate reputation model, 336 cases after casewise deletion), print the best of 10 runs with a FIMIX ' +
      'presegmentation (segments of 56.8% and 43.2%, Exhibits 5.14 and 5.15) but not the partition; the full-data ' +
      'column reproduces exactly, and the card’s best of 10 starts at the book’s search depth (336) reaches a higher ' +
      'objective (sum of R² 4.929 against 4.879) with another partition: a heuristic’s local optima. The search ' +
      'depth and maximum iterations were added as options after this check (2026-12-28).',
  },
  mc: {
    examples: [
      'muthen-mc-cfa',
      'ronkko-evermann-null',
      'ronkko-evermann-beta',
      'henseler-beta5',
      'henseler-n500',
      'henseler-loadings',
      'henseler-four',
      'goodhue-sample-size',
      'goodhue-nonnormal',
      'henseler2015-split',
      'henseler2015-high',
      'henseler2015-unequal',
      'henseler2015-close',
      'ronkko-cho-one',
      'ronkko-cho-nine',
      'ronkko-cho-nine-items',
      'ronkko-cho-unequal',
      'franke-sarstedt-cutoff',
      'franke-sarstedt-unequal',
      'dijkstra-henseler-plsc',
      'sarstedt-factor-weak',
      'sarstedt-factor-unequal',
      'sarstedt-composite-equal',
      'sarstedt-composite-unequal',
      'rhemtulla-composite-factor',
      'reinartz-power',
      'reinartz-weak',
      'henseler-sarstedt-gof-correct',
      'henseler-sarstedt-gof-misspecified',
      'henseler-sarstedt-gof-omitted',
      'goodhue-complex',
      'kock-hadaya-sample-size',
      'aguirre-reliability-medium',
      'aguirre-reliability-low',
      'wolf-cfa-weak',
      'wolf-mediation',
      'wolf-single-indicator',
      'curran-nonnormal',
      'curran-misspecified',
      'hu-bentler-true',
      'hu-bentler-cross',
      'marsh-golden-m1',
      'marsh-golden-m2',
      'marsh-complex-m1',
      'marsh-complex-m2',
      'chen2008-m1-correct',
      'chen2008-m1-smallest',
      'chen2008-m1-moderate',
      'chen2008-m1-severest',
      'chen2008-m2-correct',
      'chen2008-m2-smallest',
      'chen2008-m2-moderate',
      'chen2008-m2-severest',
      'chen2008-m3-correct',
      'chen2008-m3-smallest',
      'chen2008-m3-moderate',
      'chen2008-m3-severest',
      'bandalos2002-continuous',
      'bandalos2002-cat2-type1',
      'bandalos2002-cat2-type2',
      'bandalos2002-cat2-type3',
      'bandalos2002-cat3-type1',
      'bandalos2002-cat3-type2',
      'bandalos2002-cat3-type3',
      'bandalos2002-cat4-type1',
      'bandalos2002-cat4-type2',
      'bandalos2002-cat4-type3',
      'bandalos2002-study2',
      'aguirre-ronkko-percentile',
      'aguirre-ronkko-bca',
      'aguirre-ronkko-normal',
      'aguirre-ronkko-correlated',
      'chin-interaction-2',
      'chin-interaction-8',
      'chin-interaction-unequal',
      'qureshi-correlated',
      'qureshi-uncorrelated',
      'qureshi-small',
      'pls-bootstrap-se',
      'hair-mirror-unequal',
      'hair-mirror-equal',
      'hwang-gsca-misspecified',
      'cho-components',
      'cho-factors',
    ],
    features: ['rengine/mc'],
  },
  rsa: {
    examples: ['rsa-motcon'],
    features: [
      'rengine/rsa',
      'rengine/edwards1994::the card reproduces the squared-difference block',
    ],
  },
  match: {},
  'match:matchit': {
    title: 'Matching (MatchIt)',
    examples: ['matchit-lalonde'],
    features: ['rengine/match::matching'],
    note: 'Nearest-neighbour and full matching compared; the other MatchIt methods share the same code path.',
  },
  'match:nnmatch': {
    title: 'Nearest-neighbour matching with replacement (Abadie–Imbens)',
    features: ['rengine/nnmatch'],
  },
  'match:weighting': {
    title: 'Weighting (WeightIt)',
    examples: ['weightit-lalonde'],
    features: ['rengine/cattaneo2010::reproduces the ATE and the ATET'],
    note: 'Checked with the probit propensity score Stata uses; the logit default shares the same code path (WeightIt’s link argument).',
  },
  nca: {
    examples: ['nca-example'],
    features: ['rengine/nca', 'rengine/vanDerValk2016', 'rengine/dul2027'],
  },
  'nca:ceiling:clp': {
    title: 'C-LP ceiling line',
    features: [
      'rengine/dul2027::the final model',
      'rengine/nca::C-LP, theoretical scope and bottleneck units',
    ],
    note: 'The straight line on or above the CE-FDH corner points with the smallest sum of heights over them (NCA solves it with lpSolve, which does not run in the browser; the card takes the upper-hull edge above the corner points’ mean X, the same optimum). Where that mean falls exactly on a hull corner every line through it is optimal and lpSolve’s pick can differ (1 in 1500 random datasets); at Y’s maximum a line through the top-right corner point needs X max, where lpSolve’s line can land a rounding error beyond and NCA prints NA.',
  },
  'nca:scope:theoretical': {
    title: 'Theoretical scope',
    features: [
      'rengine/dul2027::the robustness checks',
      'rengine/nca::C-LP, theoretical scope and bottleneck units',
    ],
  },
  'nca:bottleneck:units': {
    title:
      'Bottleneck table in percentages of range or maximum, actual values or percentiles, with chosen steps',
    features: [
      'rengine/dul2027::its bottleneck table',
      'rengine/nca::C-LP, theoretical scope and bottleneck units',
    ],
  },
  'nca:exclude': {
    title: 'Leaving out chosen cases',
    features: ['rengine/dul2027::the final model'],
  },
  'nca:outliers:pairs': {
    title: 'Potential outliers in pairs of cases (k = 2), condensed or not',
    features: [
      'rengine/dul2027::potential outliers in pairs',
      'rengine/nca::potential outliers in pairs',
    ],
    note: 'As NCA 5’s nca_outliers: the candidate cases, pairs, naming and condensed rule follow its code. Entries with exactly equal effects (tied X or Y) are ordered by arithmetic noise in NCA and by size, then candidate order, in the card. NCA stops with an error for C-LP outliers under a theoretical scope (it compares the scope flag as NA); the card lists them.',
  },
  ncadiff: {
    features: ['rengine/ncaDifference::the NCA difference test card equals'],
    note: 'As NCA 5’s nca_difference: the same permutations after set.seed() (seeds as NCA 5.1, or as NCA 5.0, the version of Dul 2027’s output). With discrete data many permuted differences equal the observed one; NCA’s floating-point sums count some of these ties as smaller (seen for C-LP: p .111 instead of .132 in the book’s paired example), the card counts them all.',
  },
  'ncadiff:contrast': {
    title: 'Two conditions in one sample (contrast test)',
    examples: ['nca-difference-contrast'],
    features: ['rengine/ncaDifference::the book’s contrast test'],
  },
  'ncadiff:independent': {
    title: 'Two independent groups',
    features: ['rengine/ncaDifference::the book’s independent test'],
  },
  'ncadiff:paired': {
    title: 'Two measurements of the same cases (paired test)',
    features: ['rengine/ncaDifference::the book’s paired test'],
  },
  ncapower: {
    examples: ['nca-power-book'],
    features: [
      'rengine/ncaPower::the book’s power analysis',
      'rengine/ncaPower::sample sizes 20 and 40',
    ],
    note: 'As NCA 5’s nca_power: the same simulated samples and permutations after set.seed() (identical in NCA 5.0.2 and 5.1.0). Power is the share of replications with p below the threshold; the card’s permutation test counts permuted effect sizes tied with the observed one, which NCA’s floating-point comparison sometimes misses (seen for C-LP at n 20, effect 0.1: power .300 instead of .333).',
  },
  qca: {
    features: ['rengine/ragin2008::Chapter 7'],
  },
  'qca:minimise': {
    title: 'Truth table and minimisation (conservative, parsimonious, intermediate)',
    examples: [
      'qca-lf-lipset',
      'qca-lc-lipset-crisp',
      'qca-lc-lipset-negated',
      'qca-cvf-protest',
      'qca-cvr-calibrate',
    ],
    features: ['rengine/ragin2008::Chapter 7', 'rengine/ragin2008::Chapter 9'],
    note: 'Ragin (2008) chapters 7 and 9: a fuzzy and a crisp truth table, all three kinds of solution. Also checked against the QCA package’s documented Lipset examples.',
  },
  'qca:calibration': {
    title: 'Direct calibration with three anchors (QCA’s 0.95 at the outer anchors)',
    features: ['rengine/ragin2008::six countries differ'],
  },
  'qca:anchors:ragin': {
    title: 'Direct calibration with the outer anchors at log odds ±3 (Ragin 2008)',
    features: ['rengine/ragin2008::reproduces Table 5.2'],
  },
  'qca:consistency': {
    title: 'Consistency and coverage of a sufficient condition',
    features: ['rengine/ragin2008::Table 3.1', 'rengine/ragin2008::Tables 3.2 and 3.3'],
  },
  endo: {
    features: ['rengine/textbook::Gui et al. (2023)'],
  },
  'endo:iv': {
    title: 'Instrumental variables (ivreg)',
    examples: ['ivreg-kmenta'],
    features: [
      'rengine/endo::instrumental variables',
      'rengine/textbook::2SLS reproduces Wooldridge',
    ],
  },
  'endo:copula': {
    title: 'Gaussian copula',
    features: ['rengine/endo::Gaussian copula', 'rengine/textbook::Gui et al. (2023)'],
  },
  'endo:copula:ml': {
    title: 'Gaussian copula by maximum likelihood (one continuous regressor)',
    features: ['rengine/textbook::Gui et al. (2023)'],
  },
  'endo:copula:legacy': {
    title: 'P* as REndo up to 2.4.9 (1 − 1e-7 at the extremes)',
    features: ['rengine/textbook::Gui et al. (2023)'],
  },
  'endo:het': {
    title: 'Heteroskedasticity-based instruments (Lewbel)',
    features: [
      'rengine/endo::heteroskedasticity',
      'rengine/textbook::heteroskedastic-error instruments',
    ],
  },
  'endo:hm': {
    title: 'Higher-moment instruments',
    features: ['rengine/endo::higher-moment', 'rengine/textbook::Gui et al. (2023)'],
  },
  'endo:liv': {
    title: 'Latent instrumental variables',
    features: [
      'rengine/endo::latent instrumental',
      'rengine/textbook::latent instrumental variables on REndo',
    ],
  },
  'endo:heckman': {
    title: 'Heckman selection',
    examples: ['sampleselection-mroz'],
    features: ['rengine/endo::Heckman', 'rengine/textbook::Example 17.5'],
  },
  lmm: {
    examples: [
      'lme4-sleepstudy',
      'mplus-ex9.2a',
      'mplus-ex9.2b',
      'mplus-ex9.5',
      'mplus-ex9.14',
      'mplus-ex9.16',
      'nlme-hsb-null',
      'lee-hancock-icc-negligible',
      'tabachnick-ch15-multilevel',
    ],
    features: ['rengine/mixed::random intercepts', 'rengine/mixed::within / between'],
    note: 'The negligible-effect test of the ICC against Lee & Hancock’s (2026) own R code (Appendix C) in desktop R, on High School and Beyond and Demo.twolevel (scripts/validation/iccNest.R); the paper’s printed example reproduced from its summaries.',
  },
  'lmm:waldVariances': {
    title: 'Wald tests of the variances (as SPSS MIXED)',
    examples: ['tabachnick-ch15-multilevel'],
    features: ['rengine/tabachnickMultilevel'],
    note: 'Standard errors from the observed information at the maximum of the likelihood (Newton steps from lme4’s solution), Wald z, and a variance’s 95% interval on the log scale, against Tabachnick & Fidell’s SPSS MIXED output (Table 15.25).',
  },
  'lmm:emmeans': {
    title: 'Categorical predictors and their estimated marginal means (emmeans on lmer)',
    features: ['rengine/emm::marginal means after a multilevel regression', 'rengine/lenth2016'],
    note: 'Kenward–Roger, Satterthwaite and asymptotic df against emmeans on lmerTest::lmer (scripts/validation/emm.R); with interaction terms of factors and a second cluster level against Lenth (2016).',
  },
  glmm: {},
  'glmm:poisson': { title: 'Poisson', examples: ['mplus-ex6.6'] },
  'glmm:negbin': {
    title: 'Negative binomial',
    features: ['rengine/glmm::negative binomial', 'rengine/glmm::the AIC table'],
    note: 'GLMMadaptive::mixed_model(family = negative.binomial()) on its help page’s simulated data (scripts/validation/glmm.R).',
  },
  'glmm:zip': { title: 'Zero-inflated Poisson', examples: ['mplus-ex6.7'] },
  'glmm:zinb': {
    title: 'Zero-inflated negative binomial',
    examples: ['glmmtmb-salamanders'],
    features: [
      'rengine/glmm::zero-inflated negative binomial',
      'rengine/glmm::Brooks et al. (2017)',
    ],
    note: 'GLMMadaptive::mixed_model(family = zi.negative.binomial()) on its vignette’s simulated data (scripts/validation/glmm.R).',
  },
  'glmm:binomial': {
    title: 'Binomial',
    examples: ['glmmadaptive-cbpp'],
    features: ['rengine/sasNlmixed'],
  },
  'glmm:nbinom1': {
    title: 'Negative binomial with linear variance (nbinom1, glmmTMB)',
    features: ['rengine/glmm::the other families equal glmmTMB', 'rengine/glmmNb1'],
    note: 'Against glmmTMB(family = nbinom1()) called directly on its Salamanders data, and against an implementation independent of glmmTMB (the exact likelihood by adaptive quadrature, on the epilepsy counts: within the Laplace approximation’s error). No published random-intercept NB1 fit with its output was found (Hilbe 2011, Rabe-Hesketh & Skrondal 2022, Stata’s menbreg manual, Brooks et al. 2017); gamlss.mx’s NBII stops short of the maximum.',
  },
  'glmm:compois': {
    title: 'Conway–Maxwell–Poisson (glmmTMB)',
    features: ['rengine/glmm::the other families equal glmmTMB', 'rengine/glmm::the AIC table'],
    note: 'Against glmmTMB(family = compois()) called directly on its Salamanders data.',
  },
  'glmm:glmmTMB': {
    title: 'Laplace approximation by glmmTMB (every family, long data)',
    examples: ['glmmtmb-salamanders'],
    features: ['rengine/glmm::Brooks et al. (2017)', 'rengine/glmm::glmmTMB’s own call'],
    note: 'The Poisson, zero-inflated Poisson and negative binomial families with random slopes, correlated or not, against glmmTMB called directly on its Salamanders data.',
  },
  'glmm:dispersion': {
    title: 'A model for the negative binomial’s dispersion (glmmTMB’s dispformula)',
    examples: ['glmmtmb-salamanders'],
    features: ['rengine/glmm::Brooks et al. (2017)'],
  },
  growth: {
    examples: [
      'lavaan-growth',
      'lavaan-growth-conditional',
      'mplus-ex6.1',
      'mplus-ex6.8',
      'mplus-ex6.9',
      'mplus-ex6.10',
      'nls-growth-distal-initial',
      'nls-growth-distal-final',
      'nls-growth-exponential',
      'nls-growth-quadratic',
      'hancock-harring-linear-growth',
    ],
    features: ['rengine/longitudinal::growth matches lavaan', 'rengine/longitudinal::time-varying'],
  },
  longinvariance: ft(
    'rengine/invariance::longitudinal invariance',
    'rengine/brown2015longitudinal::Brown (2015), Table 7.7',
  ),
  riclpm: {
    examples: ['mulder-riclpm', 'nls-riclpm', 'nls-lcmsr'],
    features: [
      'rengine/longitudinal::equal lagged effects',
      'rengine/mulderHamaker2021::basic',
      'rengine/mulderHamaker2021::Extension 1',
      'rengine/mulderHamaker2021::Extension 2',
      'rengine/mulderHamaker2021::Extension 3',
    ],
  },
  dpm: {
    examples: ['dpm-wages'],
    features: ['rengine/allison2017dpm::reproduces Table 1'],
    note: 'The effects, variances and fit against the dpm package’s own example (Allison, Williams & Moral-Benito 2017) in desktop R (scripts/validation/dpm.R).',
  },
  tvem: {
    examples: ['mgcv-gamsim3-tvem', 'nls-tvem'],
    note: 'Coefficient curves and their clustered standard errors against the tvem package in desktop R (scripts/validation/tvem.R).',
  },
  lcs: {
    examples: ['lavaan-demogrowth-lcs'],
    features: ['rengine/grimm2017::Output 16.1'],
    note: 'lcsm’s help examples and the home-screen example as lcsm fits them (examples/cards/lcs).',
  },
  gmm: { examples: ['mplus-ex8.1', 'mplus-ex8.2'], features: ['rengine/mixed::native lcmm'] },
  dsem: {
    examples: ['mplus-ex6.26', 'mplus-ex9.19part1', 'mplus-ex9.24', 'mplus-ex9.30', 'mplus-ex9.33'],
    note: 'The card’s Stan run recorded in desktop R (dsem.native.test.ts) against the Mplus output, within Monte Carlo error.',
  },

  // ---- The Model tab (R engine): estimation.
  'model:pls': {
    title: 'PLS-SEM (cSEM, seminr)',
    examples: ['seminr-corprep'],
    features: [
      'rengine/published',
      'rengine/pls::reproduces the reference',
      'rengine/pls::sum-score',
      'examples/rigdon2013',
    ],
  },
  'model:plsc': {
    title: 'Consistent PLS (PLSc)',
    features: [
      'rengine/pls::reproduces the reference',
      'rengine/plsx::nonlinear PLSc',
      'examples/henseler2021',
    ],
  },
  'model:plsApproach:PLS-PM': {
    title: 'PLS path modelling (the default approach)',
    features: ['rengine/pls::reproduces the reference', 'rengine/published', 'examples/rigdon2013'],
  },
  'model:plsApproach:GSCA': {
    title: 'GSCA',
    features: ['rengine/plsx::GSCA', 'rengine/hwangTakane'],
  },
  'model:plsApproach:PCA': { title: 'Principal components', features: ['rengine/plsx::GSCA'] },
  'model:plsApproach:unit': {
    title: 'Unit weights (sum scores)',
    features: ['rengine/plsx::GSCA', 'rengine/pls::sum-score'],
  },
  'model:plsApproach:MAXVAR': {
    title: 'MAXVAR (generalised canonical correlation)',
    features: ['rengine/henseler2021cca::MAXVAR'],
  },
  'model:hocApproach:two_stage': {
    title: 'Higher-order constructs: two-stage',
    examples: ['csem-2ndorder'],
    features: ['rengine/sarstedt2019::disjoint two-stage'],
  },
  'model:hocApproach:embedded': {
    title: 'Higher-order constructs: embedded two-stage',
    examples: ['csem-2ndorder-embedded'],
    note: 'No published worked example found: Sarstedt et al. (2019) describe the embedded two-stage approach but print results only for repeated indicators and the disjoint two-stage approach (Table A2), saying the two two-stage approaches give very similar results; Hair et al. (2018, ch. 2) run only repeated indicators (checked 2026-12-26).',
  },
  'model:hocApproach:repeated': {
    title: 'Higher-order constructs: repeated indicators',
    examples: ['csem-2ndorder-repeated', 'seminr-hoc'],
    features: [
      'rengine/hoc::repeated indicators',
      'rengine/published::higher-order REPU',
      'rengine/sarstedt2019::repeated indicators',
    ],
  },
  'model:hocCheck': {
    title:
      'Higher-order constructs: guided check (HOC ρC, AVE and α from the dimensions, VIFs of the dimensions)',
    features: ['reporting/hocCheck'],
    unit: [
      {
        file: 'src/reporting/hoc.test.ts',
        reference:
          'Type detection and the checklist for the four HOC types × three approaches (Sarstedt et al. 2019)',
      },
    ],
    note: 'Against cSEM’s assess() and calculateVIFModeB() and seminr’s summary() on stage 2 of the two-stage approach; with repeated indicators against cSEM on the dimension scores and the by-hand ρC/AVE of Sarstedt et al. (2019) from the native score correlations.',
  },
  'model:pls:ordinal': {
    title: 'Ordinal PLS (OrdPLS, OrdPLSc)',
    features: ['rengine/ordinalPls', 'rengine/cantaluppi2012'],
  },
  'model:pls:categorical': {
    title: 'Categorical exogenous variables (dummy composites)',
    features: ['rengine/pls::Mode B composite of dummies'],
  },
  'model:pls:quadratic': {
    title: 'Quadratic effects',
    features: ['rengine/quadratic', 'rengine/published::quadratic effect'],
    note: 'Recovery of a known curvature, and the R engine against the built-in.',
  },
  'model:pls:interaction': {
    title: 'PLS interaction terms (two-stage, orthogonal, product indicator)',
    examples: ['seminr-interaction-methods'],
    features: ['engine/interactionMethods', 'rengine/published::moderated'],
  },
  'model:pls:htmtInference': {
    title: 'HTMT inference (bootstrap upper bound) and the failed-HTMT helper',
    features: ['measurement/htmtBootstrap', 'measurement/hair2021Htmt'],
    note: 'Every resample’s HTMT and the 95th percentile against cSEM (signed correlations) and seminr (absolute) on the same recorded resamples (scripts/validation/htmt_bootstrap.R).',
  },
  'model:pls:loadingTriage': {
    title: 'Loading triage: reliability and AVE without an indicator',
    features: ['measurement/loadingTriage', 'measurement/loadings::equals seminr and cSEM'],
    note: 'Re-estimation through seminr, cSEM and the built-in engine against plain seminr and cSEM runs on the model without the indicator (scripts/validation/loading_triage.R).',
  },
  'model:pls:fittest': {
    title: 'PLS model fit test (cSEM testOMF)',
    features: ['rengine/analyses::fit test'],
    note: 'Not yet independently verified. Henseler (2021) Figure 6.4 (ADANCO 2.3.1): the observed SRMR, d_ULS and d_G (base 10) of both models match exactly (examples/henseler2021), but ADANCO’s HI95/HI99 are about 4% above cSEM’s and the built-in engine’s for SRMR and d_ULS, beyond seed-to-seed spread; ADANCO’s implementation is not documented (closest reconstruction: Cholesky orthogonalization of centred, unstandardized data, inadmissible draws kept).',
  },
  'model:bootInterval:percentile': {
    title: 'Bootstrap, percentile intervals',
    features: [
      'rengine/bca::boot_summary',
      'rengine/analyses::bootstrap agrees',
      'rengine/published::Exhibits 6.18 and 6.19',
    ],
  },
  'model:bootInterval:bca': {
    title: 'Bootstrap, BCa intervals',
    features: ['rengine/bca', 'engine/efron1993bca'],
  },
  'model:bootInadmissible:drop': {
    title: 'Bootstrap, inadmissible PLSc draws dropped',
    features: ['engine/bootstrapOptions::inadmissible'],
  },
  'model:bootInadmissible:keep': {
    title: 'Bootstrap, inadmissible PLSc draws kept',
    examples: ['aguirre-ronkko-percentile', 'aguirre-ronkko-normal'],
    features: ['engine/bootstrapOptions::inadmissible', 'rengine/bca::inadmissible'],
    note: 'Kept draws as matrixpls keeps them by default; cSEM with .handle_inadmissibles = "ignore". A negative ρA is taken as |ρA| in kept draws (built-in engine, as cSEM and matrixpls do).',
  },
  'model:bootInterval:studentized': {
    title: 'Bootstrap, studentized intervals',
    features: ['engine/studentized'],
    note: 'The bootstrap-t interval by hand on known draws, and its inner bootstrap.',
  },
  'model:ipma': {
    title: 'Importance–performance map (cSEM)',
    features: [
      'rengine/analyses::reproduces the reference',
      'rengine/published::importance-performance map',
    ],
  },
  'model:miiv': {
    title: 'MIIV-2SLS (MIIVsem)',
    examples: ['bollen-union', 'bollen-reisenzein'],
    features: ['rengine/analyses::reproduces the reference'],
  },
  'model:cbsem:nonrecursive': {
    title: 'Nonrecursive (reciprocal) structural models',
    features: ['rengine/bowenGuo2012::reciprocal'],
    note: 'Paths both ways between two constructs (a feedback loop), with single indicators of known reliability.',
  },
  'model:cbsem:estimator:ML': {
    title: 'CB-SEM, ML (lavaan)',
    examples: [
      'lavaan-hs',
      'lavaan-poldem',
      'mplus-ex5.1',
      'kline-roth',
      'byrne-ch3-asc',
      'byrne-ch4-mbi',
    ],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:convention:wishart': {
    title: 'CB-SEM, χ² with N − 1 (Wishart likelihood: LISREL, EQS, Amos)',
    examples: [
      'bollen-ses',
      'bollen-ses-error',
      'bollen-morale',
      'eqs-werts',
      'eqs-bagozzi',
      'eqs-olsson',
      'tabachnick-ch14-wisc',
    ],
  },
  'model:cbsem:convention:asGiven': {
    title: 'CB-SEM, χ² with N and the covariance matrix as given (sample.cov.rescale = FALSE)',
    examples: ['kline-roth', 'kline-romney-somatic', 'kline-romney-medical'],
    note: 'Only χ² is printed in the book; it is the quantity the convention changes (the estimates against desktop lavaan).',
  },
  'model:cbsem:information:observed': {
    title: 'CB-SEM, standard errors from the observed information (Mplus’s default for ML)',
    examples: ['mplus-ex5.1', 'byrne-ch3-asc'],
  },
  'model:cbsem:information:expected': {
    title: 'CB-SEM, standard errors from the expected information (lavaan’s default for ML)',
    examples: ['lavaan-hs', 'lavaan-poldem'],
    features: ['examples/raykov2006::ch. 4: tau-equivalence by equality constraints'],
  },
  'model:cbsem:pooledWithin': {
    title:
      'CB-SEM, one model on several groups’ matrices: the pooled within-group matrix with N − G (Muthén 1994)',
    features: ['rengine/pooledWithin', 'examples/stapleton'],
    unit: [
      {
        file: 'src/engine/cbPooledWithin.test.ts',
        reference:
          'lavaan, likelihood = "wishart" with N − G + 1 (scripts/validation/pooled_within.R)',
      },
    ],
  },
  'model:cbsem:estimator:MLM': {
    title: 'CB-SEM, MLM (Satorra–Bentler)',
    examples: ['byrne-ch4-mbi'],
    features: ['rengine/lavaan', 'examples/brownRobust'],
  },
  'model:cbsem:modindices': {
    title:
      'CB-SEM, modification indices and expected parameter changes (lavaan and the built-in engine)',
    examples: ['byrne-ch3-asc', 'byrne-ch4-mbi', 'byrne-ch6-burnout'],
    features: ['examples/byrne'],
  },
  'model:cbsem:scaling:variance': {
    title: 'CB-SEM, factors scaled by their variance (lavaan and the built-in engine)',
    examples: ['tabachnick-ch14-wisc'],
    features: ['examples/tabachnick'],
  },
  'model:cbsem:wlsmvTest:meanVariance': {
    title: 'CB-SEM, WLSMV: Mplus 5’s mean- and variance-adjusted χ² with estimated df',
    examples: ['byrne-ch5-bdi'],
    features: ['examples/byrne'],
  },
  'model:cbsem:markerFree': {
    title:
      'CB-SEM, a first loading estimated with the scale from another held loading; a higher-order factor scaled by its variance',
    examples: ['byrne-ch5-bdi'],
    features: ['examples/byrne'],
  },
  'model:cbsem:mimic:fit': {
    title:
      'CB-SEM, robust ML: the RMSEA interval, test of close fit and SRMR as Mplus prints them (lavaan and the built-in engine)',
    examples: ['byrne-ch11-growth'],
    features: ['examples/byrne'],
  },
  'model:cbsem:lisrelC2': {
    title:
      'CB-SEM, LISREL 8’s normal-theory WLS χ² (C2) and the indices from it (lavaan and the built-in engine)',
    examples: ['tabachnick-ch14-wisc'],
    features: ['examples/tabachnick', 'examples/raykov2006'],
  },
  'model:cbsem:survey': {
    title:
      'CB-SEM, complex survey design with strata (lavaan.survey: Taylor or jackknife variance, ML or WLS, Yuan–Bentler Gamma)',
    features: ['rengine/survey', 'rengine/textbook::Oberski (2014): lavaan.survey’s Table 3'],
  },
  'model:cbsem:amosCmin': {
    title:
      'CB-SEM, Amos’s CMIN (χ² on N − G) and the indices from it (lavaan and the built-in engine)',
    features: ['rengine/textbook::Kenny, Kashy & Cook (2006): Amos'],
  },
  'model:cbsem:rmr': {
    title: 'CB-SEM, RMR (unstandardised root mean square residual; lavaan and the built-in engine)',
    examples: ['tabachnick-ch14-wisc'],
    features: ['examples/tabachnick'],
  },
  'model:cbsem:estimator:MLMV': {
    title: 'CB-SEM, MLMV',
    features: ['rengine/lavaan', 'rengine/savalei2018::Run 2, MLMV'],
  },
  'model:cbsem:estimator:MLR': {
    title: 'CB-SEM, MLR',
    examples: ['mplus-ex9.1a', 'mplus-ex9.6'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:estimator:GLS': {
    title: 'CB-SEM, GLS',
    examples: ['bollen-union-estimators', 'bollen-democracy-panel'],
    features: ['rengine/lavaan', 'rengine/textbook::ADF (WLS) and GLS reproduce Bollen'],
  },
  'model:cbsem:estimator:ULS': {
    title: 'CB-SEM, ULS',
    examples: ['bollen-union-estimators', 'bollen-democracy-panel'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:ulsWeights': {
    title:
      'CB-SEM, ULS as LISREL and EQS (each covariance weighted twice; lavaan and the built-in engine)',
    examples: ['bollen-union-estimators', 'bollen-democracy-panel'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:gfi': {
    title:
      'CB-SEM, Jöreskog and Sörbom’s GFI and AGFI (ML, GLS, ULS; lavaan and the built-in engine)',
    examples: ['bollen-democracy-panel', 'bollen-cause-mimic', 'bollen-sympathy-anger'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:srmrNoMean': {
    title: 'CB-SEM, the SRMR over the covariances only (EQS and LISREL), for a model with means',
    examples: ['hancock-harring-linear-growth'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:rls': {
    title: 'CB-SEM, the normal-theory reweighted least squares χ² (RLS; EQS) of an ML fit',
    examples: [],
    features: ['rengine/lavaan', 'examples/raykov2006'],
  },
  'model:cbsem:eqsIc': {
    title:
      'CB-SEM, AIC and CAIC as EQS prints them (χ² − 2 df, χ² − (ln N + 1) df), model and independence model',
    examples: [],
    features: ['rengine/lavaan', 'examples/raykov2006'],
  },
  'model:cbsem:hoelter': {
    title: 'CB-SEM, Hoelter’s critical N (α = .05 and .01)',
    examples: ['bollen-sympathy-anger'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:incremental': {
    title: 'CB-SEM, NFI (Δ1), RFI (ρ1), IFI (Δ2) and PNFI',
    examples: ['bollen-democracy-panel', 'bollen-cause-mimic', 'bollen-sympathy-anger'],
    features: ['rengine/lavaan'],
  },
  'model:cbsem:estimator:WLS': {
    title: 'CB-SEM, WLS (ADF)',
    features: ['rengine/adf', 'rengine/textbook::ADF (WLS) and GLS reproduce Bollen'],
  },
  'model:cbsem:estimator:WLSMV': {
    title: 'CB-SEM, WLSMV (ordinal indicators)',
    examples: ['mplus-ex3.4', 'mplus-ex5.2', 'mplus-ex5.3', 'mplus-ex5.16'],
    features: ['rengine/categorical', 'rengine/ordinalFit'],
  },
  'model:cbsem:estimator:2SLS': {
    title: 'CB-SEM, MIIV-2SLS',
    features: [
      'rengine/analyses::reproduces the reference',
      'rengine/textbook::MIIV-2SLS loadings reproduce Bollen',
      'rengine/bollen2022miiv::the MIIV-2SLS model estimator',
    ],
  },
  'model:cbsem:estimator:RML': {
    title: 'CB-SEM, robust ML (rsem)',
    features: ['rengine/rsem'],
    note: 'Not ticked. Yuan & Zhang (2012), Appendix B (open/closed-book data, Algebra as an auxiliary variable): all 11 MH(0.10) estimates as printed to seven digits (within 2e-6). Their SEs and test statistics came from EQS 6.1 (Appendix C) and are smaller than rsem 0.5’s formula (11), which the app uses: λ21 .046 and λ42 .024 printed, .058 and .054 here, while normal-theory FIML with Algebra as a saturated correlate gives .056 and .042 on data that are almost exactly normal (Mardia’s kurtosis 0.057); TRML 1.365 for 1.376.',
  },
  'model:missing:mean': {
    title: 'Missing values: mean replacement (PLS)',
    features: [
      'rengine/pls::reproduces the reference',
      'rengine/published::reproduces the path coefficients, R², total effects and f² of chapter 6',
    ],
    note: 'corp_rep with its −99 codes (pls_seminr_corp_rep).',
  },
  'model:missing:casewise': {
    title: 'Missing values: listwise deletion',
    features: ['rengine/lavaan', 'rengine/published::full-data paths (Advanced Issues chapter 5)'],
  },
  'model:missing:fiml': {
    title: 'Missing values: FIML',
    examples: ['byrne-ch11-growth'],
    features: ['rengine/categorical'],
  },
  'model:missing:mi': {
    title: 'Missing values: multiple imputation',
    examples: ['mice-nhanes', 'lavaanmi-hs', 'mplus-ex11.5', 'mplus-ex11.6'],
    features: ['rengine/mi'],
  },
  'model:missing:pairwise': {
    title: 'Missing values: pairwise deletion',
    features: ['rengine/missingTwoStage::pairwise', 'rengine/kline2011'],
  },
  'model:missing:twostage': {
    title: 'Missing values: two-stage',
    features: ['rengine/missingTwoStage::twostage', 'rengine/missingTwoStage::two-stage'],
    note: 'Savalei & Bentler (2009) print no worked example (their evidence is a simulation). Their equations are computed without lavaan in scripts/validation/savalei_bentler2009.R: the sandwich standard errors, the scaled statistic and the residual-based statistic (added to the app from the paper, Eq. 8 / 14), without and with an auxiliary variable, agree with the app to 4 decimals. The paper does not say where the complete-data information H is evaluated; lavaan and the app use the EM covariance matrix (the model-implied one gives standard errors about 2% larger in the test data).',
  },
  'model:missing:robusttwostage': {
    title: 'Missing values: robust two-stage',
    features: ['rengine/missingTwoStage::robusttwostage'],
    note:
      'Not ticked. Yuan & Zhang (2012), Table 1, “2-stage NML” (open/closed-book data, Algebra as an auxiliary ' +
      'variable, sandwich SEs): the estimates reproduce to three decimals (τ 39.187, 46.660; λ21 1.290; λ42 .882), ' +
      'but the printed SEs came from EQS 6.1 and are smaller than lavaan’s robust two-stage and rsem’s with ' +
      'varphi = 0, which agree with each other (λ21 .046 and λ42 .026 printed, .056 and .052 here; TRML 1.361 ' +
      'printed, 1.381 lavaan, 1.348 rsem). Checked 2026-12-28.',
  },
  'model:interaction:product': {
    title: 'Latent interactions: product indicators',
    features: ['engine/validation::cbmod_', 'examples/marsh2013'],
  },
  'model:interaction:lms': {
    title: 'Latent interactions: LMS (modsem)',
    examples: ['modsem-oneint', 'mplus-ex5.13'],
    features: ['rengine/modsem', 'rengine/modsemBoot'],
  },
  'model:interaction:qml': {
    title: 'Latent interactions: QML (modsem)',
    features: ['rengine/modsem'],
    note: 'Klein & Muthén (2007) analyse data that are not public; Mplus has no QML; modsem’s own preprint (its authors) is not independent (searched 2026-12-28).',
  },
  'model:cbsem:admissibility': {
    title: 'CB-SEM admissibility check',
    features: ['rengine/admissibility', 'rengine/kline2011::Heywood'],
    note: 'Eigenvalues of the model matrices, negative variances and their Wald intervals, latent correlations and vcov against direct lavaan calls on improper solutions (Kline’s Heywood case, an over-factored Holzinger–Swineford model in one and two groups, ordinal items with empty cells; scripts/validation/admissibility.R).',
  },
  'model:cbsem:multigroup': {
    title: 'Multiple groups and invariance',
    examples: [
      'lavaan-hs-groups',
      'mplus-ex5.14',
      'mplus-ex5.15',
      'mplus-ex5.18',
      'byrne-ch7-mbi-groups',
      'byrne-ch8-sdq-means',
      'byrne-ch9-causal-groups',
    ],
    features: ['rengine/multigroup', 'rengine/groupBoot', 'examples/thompsonGreen'],
  },
  'model:cbsem:twolevel': {
    title: 'Two-level SEM',
    examples: ['lavaan-twolevel', 'mplus-ex9.1a', 'mplus-ex9.6', 'mplus-ex9.12'],
    features: ['rengine/twolevel'],
  },
  'model:cbsem:esem': {
    title: 'ESEM and bifactor rotations',
    examples: ['lavaan-hs-esem', 'mplus-ex4.1part2', 'mplus-ex5.24', 'mplus-ex5.25'],
    features: ['rengine/esem', 'examples/bifactor'],
  },
  'model:cbsem:strata:sandwich': {
    title:
      'CB-SEM, strata by Mplus’s TYPE = COMPLEX with STRATIFICATION: the MLR sandwich over the strata (FIML allowed)',
    features: ['rengine/keith2019::the sandwich over the strata reproduces'],
    note: 'Bread: the inverse observed information (Mplus’s MLR); meat: within each stratum the units’ score totals centred at the stratum mean, times n_h / (n_h − 1). The scaled test (Yuan–Bentler T2*) and the baseline’s use the same meat with the saturated model’s trace. With FIML lavaan’s robust CFI/TLI/RMSEA ignore the strata and are left out, with a note. Equal to lavaan’s MLR (×√(n/(n − 1))) with one stratum, and to lavaan’s cluster = with clusters nested in one stratum.',
  },
  'model:cbsem:complex': {
    title: 'Cluster-robust standard errors (COMPLEX)',
    features: ['rengine/complex'],
    note: 'Oberski (2014) prints clusters without strata only for the design-based fit (model:cbsem:designBased, ticked). lavaan’s own cluster = (the sandwich, MLR’s scaled test) gives the same estimates but χ² 4.157 (scaling 1.419) on Cardinale’s streams against the design-based 3.88 (1.52): a different method, so not his numbers. Still needs an Mplus TYPE = COMPLEX example with printed output (Keith 2019, ch. 22, data not available).',
  },
  'model:cbsem:designBased': {
    title:
      'CB-SEM, sampling clusters and weights without strata fitted to design-based moments (lavaan.survey)',
    features: [
      'rengine/survey',
      'rengine/textbook::Oberski (2014), sections 4.3 and 4.4: clusters without strata',
    ],
  },
  'model:cbsem:weights': {
    title: 'Sampling weights',
    features: ['rengine/weights', 'rengine/textbook::Oberski (2014): lavaan.survey’s Table 3'],
  },
  'model:cbsem:means': {
    title: 'Mean structures',
    examples: ['lavaan-hs-means', 'mplus-ex3.11', 'mplus-ex5.1', 'byrne-ch3-asc'],
    features: ['rengine/means'],
  },
  'model:cbsem:constraints': {
    title: 'Equality constraints, defined parameters',
    features: ['rengine/constraints', 'examples/raykov2006'],
  },
  'model:cbsem:inequality': {
    title: 'Inequality constraints',
    features: [
      'rengine/inequality',
      'rengine/rindskopf1983::Rindskopf (1983), Table 2: lower bounds on the error variances, all binding',
      'rengine/rindskopf1983::Rindskopf (1983), Table 3: ordered error variances, binding',
      'rengine/rindskopf1983::Dillon, Kumar & Mulani (1987), Table 2',
    ],
    note: 'Mplus ex. 5.20 (ve2 > ve5, ve4 > 0) reproduces its printed output, but neither inequality binds there (ve2 .408, ve5 .277); Rindskopf (1983) supplies binding ones, and Dillon, Kumar & Mulani (1987) a real Heywood case held at zero.',
  },
  'model:cbsem:newParameters': {
    title: 'New parameters (Mplus NEW) and nonlinear constraints with exp(), log(), sqrt()',
    features: ['rengine/jenssbayley'],
  },
  'model:cbsem:fixedValues': {
    title: 'Parameters fixed at values',
    examples: ['byrne-ch11-growth'],
    features: ['rengine/fixedValues'],
  },
  'model:cbsem:zeroCovariance': {
    title: 'Covariances fixed at zero',
    examples: ['byrne-ch11-growth'],
    features: ['rengine/zeroCovariance'],
  },
  'model:cbsem:composites': {
    title: 'Composites in CB-SEM',
    features: ['rengine/cbComposite', 'rengine/twente2026cca'],
  },
  'model:cbsem:composites:ofFactors': {
    title: 'A composite of common factors in CB-SEM (one-step approach)',
    features: [
      'rengine/cbComposite::a composite of common factors',
      'rengine/cbComposite::Yu et al. (2023) service quality',
    ],
    note: 'Yu, Schuberth & Henseler (2023), Table 2 (service quality, a composite of five factors) is the published example, with its data and code (Data S1). Its χ² 1035.049 is not the minimum for those data: the one-step approach here and the paper’s own refined H–O code both reach 963.359 (216 df, CFI .907, SRMR .059, SQ → SAT .911) on the 6-point scale or the items divided by 2 to 100; on the 0–100 file lavaan stops early (967.635 and 965.029, reported as converged). So the entry is checked against the direct lavaan call and the minimum, not ticked against the printed table.',
  },
  'model:cbsem:tech4': {
    title: 'Implied latent moments (TECH4)',
    features: ['rengine/tech4', 'rengine/geiser2013'],
    note: 'Published TECH4 output reproduced for exogenous factors (Geiser 2013), where the implied moments are the estimated ones; for endogenous factors (total variances, implied means) the check is against lavaan’s defined parameters only. Wang & Wang (2012) Table 3.1 (MIMIC) would cover them: the book’s data file BSI_18.dat is still missing.',
  },
  'model:cbsem:reliability': {
    title: 'Reliability (omega, alpha)',
    features: [
      'rengine/reliability',
      'rengine/reliabilitySingle',
      'examples/raykov2006::reliability coefficient ρ .891',
    ],
  },
  'model:cbsem:scores': {
    title: 'Factor scores and plausible values',
    features: ['rengine/scores'],
    note:
      'Grice (2001) prints factor score coefficients and determinacy for WISC-III scores of 215 children, but ' +
      'not their correlation matrix; it is in Grice, Krohn & Logerquist (1999), on the download list ' +
      '(checked 2026-12-28).',
  },
  'model:cbsem:proxies': {
    title:
      'Score proxies: factor determinacy, Guttman’s minimum correlation, sum score–factor correlation',
    features: ['rengine/proxy', 'rengine/brown2015determinacy'],
  },
  'model:process': {
    title: 'Conditional process analysis (PROCESS models)',
    examples: ['manymome-med', 'manymome-modmed', 'manymome-serial'],
    features: ['rengine/cpa', 'rengine/cpaCategorical', 'rengine/cpaGlm', 'rengine/cpaSam'],
  },

  // ---- The built-in TypeScript engine (Settings → engine: built-in).
  'builtin:pls': {
    title: 'Built-in PLS-SEM',
    features: ['engine/validation::pls_', 'engine/pls', 'rengine/published'],
  },
  'builtin:plsc': {
    title: 'Built-in PLSc',
    features: ['engine/validation::plsc_', 'engine/plsc', 'examples/henseler2021'],
  },
  'builtin:cbsem': {
    title: 'Built-in CB-SEM (ML, MLM, MLMV, MLR, GLS, ULS)',
    features: [
      'engine/validation::cb_lavaan',
      'engine/validation::cov_lavaan',
      'engine/validation::emse_',
      'engine/cbsem',
      'engine/fixedValues',
      'engine/zeroCovariance',
      'examples/byrne::reproduces Tables 3.5 and 3.6',
      'examples/byrne::reproduces Figure 4.3',
    ],
  },
  'builtin:miiv': {
    title: 'Built-in MIIV-2SLS',
    features: [
      'engine/validation::miiv_',
      'engine/miivVariance',
      'rengine/textbook::MIIV-2SLS loadings reproduce Bollen',
    ],
  },
  'builtin:ipma': {
    title: 'Built-in IPMA',
    features: ['engine/validation::ipma_', 'rengine/published::importance-performance map'],
  },
  'builtin:mcci': {
    title: 'Built-in Monte Carlo CIs of indirect effects',
    features: ['engine/validation::mcci_', 'engine/preacherSelig'],
  },
  'builtin:jn': {
    title: 'Built-in Johnson–Neyman (conditional effects)',
    features: ['engine/validation::cbmod_', 'engine/hayesJohnsonNeyman'],
    note: 'Conditional effects and SEs against lavaan’s defined parameters (cbmod cases).',
  },
  'builtin:bootstrap': {
    title: 'Built-in bootstrap (percentile)',
    features: [
      'rengine/bca::boot_summary',
      'rengine/analyses::bootstrap agrees',
      'rengine/published::Exhibits 6.18 and 6.19',
    ],
  },
  'builtin:fit': {
    title: 'Built-in PLS fit test',
    features: ['engine/fit::testOMF'],
    note: 'Observed discrepancies exactly, bootstrap quantiles within Monte Carlo error of cSEM::testOMF (scripts/validation/fit_test.R); inadmissible PLSc draws dropped per model as testOMF does (kept on request; before 2026-12-22 always kept). Not yet independently verified: see model:pls:fittest on ADANCO.',
  },
  'builtin:copula': {
    title: 'Gaussian copula terms',
    features: ['engine/copula'],
    note: 'Hult et al. (2018), Journal of International Marketing 26(3), Table 2, on the corporate reputation data (N = 336): the original model reproduces exactly (.016, .331, .509). The copula models depend on how P* treats the empirical CDF value of 1. The app follows REndo 2.5.0 (n / (n + 1)), which is far from the paper (CUSA model .789 against .582). Capping at 1 − 1e-7, as older REndo did, reproduces models 1, 2 and 4 within .003, but no cap reproduces the four models with cCUSA (always .06–.07 away; CUSA is a single 7-point item with 19% of cases tied at its maximum). The authors’ R code (pls-sem.com, footnote 4) could not be reached on 2026-12-22. Not reproduced.',
  },
  'builtin:wpls': {
    title: 'Weighted PLS',
    features: ['engine/wpls'],
    note: 'Integer weights equal the repeated-rows unweighted estimates; a weighted correlation by hand.',
  },
  'builtin:interaction': {
    title: 'PLS interaction methods',
    features: ['engine/interactionMethods', 'rengine/published::moderated'],
  },
  'builtin:plscNonlinear': {
    title: 'Nonlinear PLSc (interactions, quadratic terms)',
    features: ['engine/plscNonlinear'],
  },
  'builtin:quadratic': {
    title: 'Quadratic effects',
    features: ['engine/quadratic', 'rengine/quadratic', 'rengine/published::quadratic effect'],
  },
  'builtin:categorical': {
    title: 'Categorical exogenous variables (dummy composites)',
    features: ['rengine/pls::Mode B composite of dummies'],
    note: 'The same test runs the built-in engine on corp_rep’s service type against cSEM (scripts/validation/categorical_pls.R).',
  },
  'builtin:montecarlo': {
    title: 'Monte Carlo simulation',
    features: ['rengine/mc'],
    note: 'R and built-in simulations agree within Monte Carlo error.',
  },
  'builtin:nonnormal': {
    title: 'Non-normal data (Vale–Maurelli)',
    features: ['engine/nonnormal', 'engine/fleishmanValeMaurelli'],
  },
  'builtin:stats': {
    title: 'Distributions (t, χ²)',
    features: ['engine/stats', 'engine/statsTables'],
  },
};

// The independent verification (verified.ts) on the entries it ticks.
for (const [key, tick] of Object.entries(VERIFIED))
  if (CARD_EVIDENCE[key]) CARD_EVIDENCE[key] = { ...CARD_EVIDENCE[key], ...tick };
// The weaker status (packageChecked.ts): the package's own documented example, where no published source exists.
for (const [key, checked] of Object.entries(PACKAGE_CHECKED))
  if (CARD_EVIDENCE[key]) CARD_EVIDENCE[key] = { ...CARD_EVIDENCE[key], packageChecked: checked };

/** The class of an entry's evidence: the strongest kind it names. */
export function evidenceClass(e: CardEvidence): EvidenceClass {
  if (e.none) return 'none';
  if (e.todo) return 'todo';
  if (e.examples?.length) return 'examples';
  if (e.features?.length) return 'features';
  return e.unit?.length ? 'unit' : 'modes';
}

/** A feature reference's file key and test filter. */
export const splitFeature = (ref: FeatureRef): { file: string; test?: string } => {
  const i = ref.indexOf('::');
  return i < 0 ? { file: ref } : { file: ref.slice(0, i), test: ref.slice(i + 2) };
};

/** Whether a feature check (id `file::test name`) is one an entry names. */
export function featureMatches(ref: FeatureRef, checkId: string): boolean {
  const { file, test } = splitFeature(ref);
  return (
    checkId.startsWith(`${file}::`) && (!test || checkId.slice(file.length + 2).includes(test))
  );
}

/** Whether an entry names an example check (by id) or a feature check (by one of its feature references). */
export const entryNames = (e: CardEvidence, subject: 'example' | 'feature', id: string): boolean =>
  subject === 'example'
    ? !!e.examples?.includes(id)
    : !!e.features?.some((f) => featureMatches(f, id));

/** The manifest entries a feature check or an example check is evidence for. */
export function cardsOfCheck(subject: 'example' | 'feature', id: string): string[] {
  return Object.keys(CARD_EVIDENCE).filter((k) => entryNames(CARD_EVIDENCE[k], subject, id));
}
