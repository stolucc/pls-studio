// Basic statistical tests (R/tests.R, base R stats): t-tests, ANOVA and ANCOVA,
// repeated-measures ANOVA, MANOVA, correlations, contingency tables, binomial
// and multinomial tests.

import type { Dataset } from '../engine/types';
import { R_PACKAGES, rCall, rScript, rStrings, type RPackage } from './bridge';
import { rBound, rColumns, rList, rNum } from './rjson';
import type { REngineInfo } from './lavaan';
import { emmRequest, parseEmm, type EmmOptions, type EmmResult } from './emm';
import {
  resamplingField,
  rObj,
  type BootInterval,
  type PermutationTest,
  type ResamplingEcho,
  type ResamplingOptions,
  type TrimmedTest,
} from './resampling';

export type Alternative = 'two.sided' | 'greater' | 'less';
export interface HTest {
  stat: number;
  df?: number | number[] | null;
  p: number;
  ciLow?: number | null;
  ciHigh?: number | null;
  estimate?: number | null;
}
export interface Desc {
  n: number;
  mean: number;
  sd?: number | null;
  se?: number | null;
  median: number;
}

/** An effect size with its confidence interval (effectsize); a one-sided interval has one open end (null). */
export interface EffectSize {
  /** d, g, dWelch, glass, rb (t-tests), cramerV, phi (contingency), epsilon2 (Kruskal-Wallis). */
  id: string;
  est: number;
  ciLow: number | null;
  ciHigh: number | null;
}
/** Equivalence bounds of a t-test: differences in raw units or standardised (Cohen's d). */
export interface TostBounds {
  low: number;
  high: number;
  units: 'raw' | 'smd';
}
/** A t-test's equivalence test (TOSTER::t_TOST). */
export interface TostResult {
  lower: { t: number; df: number; p: number };
  upper: { t: number; df: number; p: number };
  /** The TOST p-value: the larger of the two one-sided tests'. */
  p: number;
  low: number;
  high: number;
  lowSmd: number;
  highSmd: number;
  raw: { label: string; est: number; ciLow: number; ciHigh: number };
  smd: { label: string; est: number; ciLow: number; ciHigh: number };
  /** The level of the intervals: 1 - 2 alpha. */
  level: number;
}

export interface TTestInput {
  type: 'one' | 'paired' | 'independent';
  vars: string[];
  pairs: [string, string][];
  group: string;
  testValue: number;
  student: boolean;
  welch: boolean;
  rank: boolean;
  /**
   * Wilcoxon's p-value: the normal approximation with the continuity correction (default; R's exact = FALSE),
   * without it (Hollander, Wolfe & Chicken; SPSS), or exact where defined (no ties).
   */
  rankP?: RankP;
  /** The Hodges–Lehmann estimate and its interval with Wilcoxon's test. */
  rankCi?: boolean;
  /** Independent samples: the centre of Levene's test (absent: median). */
  leveneCenter?: LeveneCenter;
  alternative: Alternative;
  confidence: number;
  /** Effect sizes with confidence intervals (effectsize). */
  effectSizes?: boolean;
  /** An equivalence test (TOSTER) with these bounds; absent for none. */
  tost?: TostBounds;
  /** Trimmed means (Yuen), bootstrap intervals, permutation tests; absent: none. */
  resampling?: ResamplingOptions | null;
  /** The seed of the resampling (the project's). */
  seed?: number;
}
export interface TTestRow {
  label: string;
  variables: string[];
  /** Why this variable (pair) could not be tested, in R's words (absent or null: it was tested). */
  error?: string | null;
  student: HTest | null;
  welch: HTest | null;
  rank: HTest | null;
  /** With exact p-values asked for: whether this row's is exact (ties fall back to the normal approximation). */
  rankExact?: boolean | null;
  d: number;
  dWelch?: number | null;
  rankBiserial?: number | null;
  levene: { stat: number; df1: number; df2: number; p: number } | null;
  shapiro: (HTest | null)[];
  descriptives: Desc[];
  effects?: EffectSize[];
  tost?: TostResult | null;
  resampling?: {
    trimmed: TrimmedTest | null;
    bootstrap: BootInterval | null;
    permutation: PermutationTest | null;
  } | null;
}
export interface TTestResult {
  type: TTestInput['type'];
  alternative: Alternative;
  testValue: number;
  confidence: number;
  groups: string[] | null;
  rows: TTestRow[];
  rankP?: RankP | null;
  rankCi?: boolean | null;
  /** The centre of Levene's test (absent in results from before the option: median). */
  leveneCenter?: LeveneCenter | null;
  resampling?: ResamplingEcho | null;
  warnings: string[];
  engine: REngineInfo;
}
export type RankP = 'corrected' | 'normal' | 'exact';
/**
 * Levene's test: absolute deviations from each group's median (Brown–Forsythe; NIST, car's default) or mean
 * (Levene 1960; SPSS).
 */
export type LeveneCenter = 'median' | 'mean';
/** The ordered alternative of the Jonckheere–Terpstra test: along the factor's levels or against them. */
export type JonckheereDirection = 'increasing' | 'decreasing';
/** Page's test (Hollander, Wolfe & Chicken 2014, sec. 7.2). */
export interface PageResult {
  direction: JonckheereDirection;
  /** The sum of j R_j over the levels' within-block rank sums. */
  L: number;
  mean: number;
  /** The null variance over the permutations of each block's ranks (ties included). */
  var: number;
  z: number;
  /** Upper-tail normal p of z. */
  p: number;
  /** Exact p (null above 8 levels). */
  pExact: number | null;
}
/** The Jonckheere–Terpstra test (Hollander, Wolfe & Chicken 2014, sec. 6.2). */
export interface JonckheereResult {
  direction: JonckheereDirection;
  /** The sum of the Mann–Whitney counts of every ordered pair of groups (ties 1/2). */
  J: number;
  mean: number;
  /** The null variance, corrected for ties. */
  var: number;
  z: number;
  /** Upper-tail normal p of z. */
  p: number;
  /** Exact p given the ties (null when the recursion is too large). */
  pExact: number | null;
  /** With ties: the exact p from the null distribution of untied data (the tables); absent without ties. */
  pExactUntied?: number | null;
}

export interface AnovaInput {
  dependent: string;
  factors: string[];
  covariates: string[];
  ssType: 'I' | 'III';
  interactions: boolean;
  confidence: number;
  /** Effect sizes with confidence intervals (effectsize). */
  effectSizes?: boolean;
  /** The seed of the bootstrap interval of Kruskal-Wallis's epsilon-squared. */
  seed?: number;
  /** One factor: the adjustment of Dunn's comparisons (absent: Holm). */
  adjust?: PAdjust;
  /** One factor: Kruskal–Wallis's exact p too (every assignment of the ranks; up to a million). */
  kruskalExact?: boolean;
  /** The centre of Levene's test (absent: median). */
  leveneCenter?: LeveneCenter;
  /** One factor: the Jonckheere–Terpstra test, levels in their order or reversed (absent: none). */
  jonckheere?: JonckheereDirection;
  /** Estimated marginal means, post hoc tests, simple effects, contrasts (emmeans); absent: none. */
  emm?: EmmOptions | null;
  /** Robust ANOVA on trimmed means (one or two factors), permutation test (one factor); absent: none. */
  resampling?: ResamplingOptions | null;
}
/** An ANOVA term's effect sizes with their intervals (effectsize). */
export interface AnovaEffect {
  term: string;
  eta2: Omit<EffectSize, 'id'>;
  partialEta2: Omit<EffectSize, 'id'>;
  omega2: Omit<EffectSize, 'id'>;
  partialOmega2: Omit<EffectSize, 'id'>;
}
export interface AnovaRow {
  term: string;
  ss: number;
  df: number;
  ms: number;
  f: number;
  p: number;
  eta2: number;
  partialEta2: number;
  omega2: number;
}
export interface AnovaResult {
  dependent: string;
  factors: string[];
  covariates: string[];
  ssType: 'I' | 'III';
  formula: string;
  table: AnovaRow[];
  residual: { ss: number; df: number; ms: number };
  n: number;
  levene: { stat: number; df1: number; df2: number; p: number };
  /** The centre of Levene's test (absent in results from before the option: median). */
  leveneCenter?: LeveneCenter | null;
  /** Bartlett's test across the cells (null when a cell has fewer than two cases; absent in older results). */
  bartlett?: HTest | null;
  shapiro: HTest | null;
  welch: HTest | null;
  /** One factor: why Welch's ANOVA was not run (a group with fewer than two cases); absent or null: it was. */
  welchUnavailable?: string | null;
  kruskal: HTest | null;
  /** Kruskal–Wallis's exact p (NA above a million assignments) and the number of assignments. */
  kruskalExact?: { p: number | null; arrangements: number } | null;
  /** One factor, when asked for: the Jonckheere–Terpstra test. */
  jonckheere?: JonckheereResult | null;
  tukey: { comparison: string; diff: number; ciLow: number; ciHigh: number; p: number }[] | null;
  /** One factor: pairwise Wilcoxon rank-sum tests after Kruskal-Wallis, p adjusted by Holm (absent in results from before they were added). */
  pairwiseRank?: { comparison: string; pHolm: number }[] | null;
  /** One factor: Dunn's test of every pair of groups (mean ranks, tie-corrected), p adjusted by `adjust`. */
  dunn?: { comparison: string; z: number; p: number; pAdjusted: number }[] | null;
  adjust?: PAdjust;
  cells: (Desc & { cell: string })[];
  effects?: AnovaEffect[] | null;
  epsilon2?: EffectSize | null;
  emm?: EmmResult | null;
  /** (analyses/resampling.tsx AnovaResampling) */
  resampling?: Record<string, unknown> | null;
  warnings: string[];
  engine: REngineInfo;
}

/** A within-subject factor of a several-factor design: its name and the names of its levels. */
export interface WithinFactor {
  name: string;
  levels: string[];
}
/**
 * One within-subject factor: `levels` (one wide column per level) and `factorName`. Several (SPSS's "define factors"):
 * `factors` (two or more) and `cells`, one column per combination of levels, the first factor varying slowest.
 */
export interface RmAnovaInput {
  levels: string[];
  factorName: string;
  between: string;
  factors?: WithinFactor[];
  cells?: string[];
  /** Further between-subjects factors, crossed with `between` (car::Anova, type II); absent with one or none. */
  moreBetween?: string[];
  /** One within factor, no between factor: the adjustment of Conover's comparisons (absent: Holm). */
  adjust?: PAdjust;
  /** One within factor, no between factor: Page's test, levels in their order or reversed (absent: none). */
  page?: JonckheereDirection;
  /** Estimated marginal means (emmeans on the multivariate model of the cells); absent: none. */
  emm?: EmmOptions | null;
  /** The confidence level of the marginal means' intervals (default 0.95). */
  confidence?: number;
}
/** Several within factors: the design's columns (otherwise the levels). */
export const rmColumns = (
  i: Pick<RmAnovaInput, 'levels' | 'factors' | 'cells' | 'between' | 'moreBetween'>,
) =>
  [
    ...((i.factors?.length ?? 0) >= 2 ? (i.cells ?? []) : i.levels),
    i.between,
    ...(i.moreBetween ?? []),
  ].filter(Boolean);
/** `stratum`: with several within factors, the within effect whose error stratum the row is in. */
export interface RmRow {
  term: string;
  ss: number;
  df: number;
  ms: number;
  f?: number | null;
  p?: number | null;
  partialEta2?: number | null;
  stratum?: string;
}
export interface RmSphericity {
  term: string;
  df: number;
  w: number;
  p: number;
  gg: number;
  hf: number;
}
export interface RmAnovaResult {
  factorName: string;
  levels: string[];
  between: string;
  n: number;
  within: RmRow[];
  betweenTable: RmRow[];
  /** One within factor (null with several: see sphericityTable). */
  sphericity: { w: number; p: number; gg: number; hf: number } | null;
  /** Several within factors: Mauchly's test and the epsilons of each within effect with more than one degree of freedom. */
  sphericityTable?: RmSphericity[];
  factors?: WithinFactor[];
  corrected: { term: string; p: number; pGG: number; pHF: number }[];
  /**
   * One within factor: the multivariate approach (profile analysis), Pillai, Wilks, Hotelling–Lawley and Roy for the
   * within factor (flatness) and its interaction with the between factor (parallelism); anova.mlm. Absent in results
   * from before they were added, and with several within or between factors.
   */
  multivariate?: MultivariateTest[];
  friedman: HTest | null;
  /** One within factor, no between factor, when asked for: Page's test of ordered alternatives. */
  page?: PageResult | null;
  /** One within factor, no between factor: Conover's test of every pair of levels after Friedman, adjusted by `adjust`. */
  conover?: { comparison: string; t: number; df: number; p: number; pAdjusted: number }[];
  adjust?: PAdjust;
  cells: (Desc & { cell: string })[];
  warnings: string[];
  engine: REngineInfo;
  /** Every pair of levels by a paired t-test, p adjusted by Holm (absent in results from before they were added); with several
   *  within factors, each factor's levels (the subjects' means over the other factors), Holm within the factor. */
  posthoc?: {
    comparison: string;
    diff: number;
    t: number;
    df: number;
    p: number;
    pHolm: number;
    factor?: string;
  }[];
  /** Several within factors and no between factor: Friedman's test of each factor on the subjects' means of its levels. */
  friedmanTable?: { term: string; stat: number; df: number; p: number }[];
  /** Several between factors: their names, and the type of the tests (II, car::Anova). */
  betweenFactors?: string[];
  ssType?: 'II';
  emm?: EmmResult | null;
}

/** One multivariate test (Pillai, Wilks, Hotelling-Lawley or Roy) of each term, with its F approximation. */
export interface MultivariateTest {
  test: string;
  rows: {
    term: string;
    df: number;
    value: number;
    f: number;
    df1: number;
    df2: number;
    p: number;
  }[];
}

export interface ManovaInput {
  dependents: string[];
  factors: string[];
  interactions: boolean;
  /**
   * Type III (every term adjusted for all others; SPSS and SAS GLM's default) or type I (sequential, R's
   * summary.manova). Absent in projects from before the choice: type I, as those cards computed.
   */
  ssType?: 'I' | 'III';
}
export interface ManovaResult {
  dependents: string[];
  factors: string[];
  /** Absent in results from before the choice: type I. */
  ssType?: 'I' | 'III';
  n: number;
  tests: {
    test: string;
    rows: {
      term: string;
      df: number;
      value: number;
      f: number;
      df1: number;
      df2: number;
      p: number;
    }[];
  }[];
  warnings: string[];
  engine: REngineInfo;
}

/** `polychoric`: lavaan's lavCor for ordinal variables (polychoric, tetrachoric, polyserial; Pearson between continuous ones). */
/** `exact`: Spearman and Kendall p-values by R's exact = TRUE where defined (no ties; Kendall at most 200, Spearman 1,289 cases). */
export interface CorrelationInput {
  vars: string[];
  method: 'pearson' | 'spearman' | 'kendall' | 'polychoric';
  alternative: Alternative;
  deletion: 'pairwise' | 'listwise';
  confidence: number;
  exact?: boolean;
  /** Spearman's large-sample p-values by z = rs √(n − 1) (Hollander, Wolfe & Chicken), not R's t on n − 2 df (Siegel). */
  spearmanZ?: boolean;
  /** Equivalence tests of every pair (TOSTER): bounds -tostBound and tostBound. */
  tostBound?: number;
  /** Bootstrap intervals of r, permutation tests (not Kendall); absent: none. */
  resampling?: ResamplingOptions | null;
  seed?: number;
}
/** A pair's equivalence test (TOSTER::z_cor_test). */
export interface CorrelationTost {
  r: number;
  z: number;
  p: number;
  ciLow: number;
  ciHigh: number;
  /** The level of the interval: 1 - 2 alpha. */
  level: number;
}
/** `stat`: t, S, T or (polychoric) z; `se` and `kind` with polychoric. */
export interface CorrelationPair {
  a: string;
  b: string;
  r: number;
  p: number;
  n: number;
  stat: number;
  ciLow?: number | null;
  ciHigh?: number | null;
  se?: number;
  kind?: 'polychoric' | 'tetrachoric' | 'polyserial' | 'pearson';
  exact?: boolean | null;
  tost?: CorrelationTost | null;
  bootstrap?: BootInterval | null;
  permutation?: PermutationTest | null;
}
/** Polychoric: each ordinal pair's test of the bivariate normal model (observed against implied two-way table). */
export interface CorrelationNormality {
  a: string;
  b: string;
  df: number;
  x2: number;
  x2p: number;
  g2: number;
  g2p: number;
}
export interface CorrelationResult {
  method: CorrelationInput['method'];
  alternative: Alternative;
  confidence: number;
  deletion: CorrelationInput['deletion'];
  vars: string[];
  pairs: CorrelationPair[];
  /** Polychoric: the variables treated as ordinal (integer values, at most 8 categories), and the normality tests. */
  ordinal?: string[];
  normality?: CorrelationNormality[];
  /** Exact p-values were asked for (each pair's `exact`: whether it got one). */
  exact?: boolean;
  /** Spearman's large-sample p-values by z = rs √(n − 1). */
  spearmanZ?: boolean;
  tostBound?: number | null;
  resampling?: ResamplingEcho | null;
  warnings: string[];
  engine: REngineInfo;
}

/** `paired`: the rows and columns are the same subjects' two measurements on the same categories (McNemar, Bowker). */
export interface ContingencyInput {
  rows: string;
  columns: string;
  counts: string;
  confidence: number;
  /** Cramér's V and phi with confidence intervals (effectsize). */
  effectSizes?: boolean;
  paired?: true;
}
/**
 * The paired tests: the square table on the categories of both measurements; for 2 x 2 McNemar's chi-square without
 * and with the continuity correction and the exact (binomial) test of the discordant pairs b and c; for k x k
 * Bowker's test of symmetry (over the pairs of cells that hold any subjects).
 */
export interface PairedTests {
  levels: string[];
  counts: number[][];
  mcnemar: HTest | null;
  mcnemarCorrected: HTest | null;
  exact: { p: number; b: number; c: number } | null;
  bowker: { stat: number; df: number; p: number } | null;
}
export interface ContingencyResult {
  rows: string;
  columns: string;
  rowLevels: string[];
  colLevels: string[];
  counts: number[][];
  expected: number[][];
  n: number;
  chisq: HTest;
  yates: HTest | null;
  likelihoodRatio: { stat: number; df: number; p: number };
  fisher: HTest | null;
  cramerV: number;
  phi: number | null;
  oddsRatio: { est: number; ciLow: number; ciHigh: number } | null;
  effects?: EffectSize[] | null;
  paired?: PairedTests;
  confidence: number;
  warnings: string[];
  engine: REngineInfo;
}

/** The p-value adjustments of post hoc comparisons (R's p.adjust). */
export type PAdjust = 'holm' | 'bonferroni' | 'BH';
/** `cochran`: Cochran's Q of the binary measures `vars`, pairwise McNemar tests adjusted by `adjust` (absent: Holm). */
export interface FreqTestInput {
  type: 'binomial' | 'multinomial' | 'cochran';
  variable: string;
  testValue: number;
  proportions: number[];
  alternative: Alternative;
  confidence: number;
  vars?: string[];
  adjust?: PAdjust;
  /** Binomial: the exact test (default) or the large-sample z (Hollander, Wolfe & Chicken, eq. 2.9). */
  binomTest?: BinomTest;
  /** Binomial: Clopper–Pearson's exact interval (default), Wilson's score, Agresti–Coull's or Laplace–Wald's. */
  binomInterval?: BinomInterval;
  /** Binomial: clip the Agresti–Coull or Laplace–Wald interval to [0, 1] (default: as the formula gives it). */
  binomClip?: boolean;
}
export type BinomTest = 'exact' | 'z';
export type BinomInterval = 'clopper' | 'wilson' | 'agresti' | 'wald';
/** A pair of measures after Cochran's Q: McNemar's test (continuity-corrected) and the exact test, adjusted. */
export interface CochranPair {
  comparison: string;
  b: number;
  c: number;
  chisq: number;
  p: number;
  pAdjusted: number;
  pExact: number;
  pExactAdjusted: number;
}
export interface FreqTestResult {
  type: FreqTestInput['type'];
  variable: string;
  levels: string[];
  counts: number[];
  n: number;
  alternative: Alternative;
  confidence: number;
  binomial: (HTest & { proportion: number })[] | null;
  testValue: number | null;
  binomTest?: BinomTest | null;
  binomInterval?: BinomInterval | null;
  /** The interval was clipped to [0, 1] (only when asked, for Agresti–Coull or Laplace–Wald). */
  binomClip?: boolean | null;
  multinomial: (HTest & { expected: number[] }) | null;
  /** Cochran's Q: the measures, the value counted as 1, each measure's share of it, the test and the pairs. */
  vars?: string[];
  success?: string;
  proportions?: number[];
  cochran?: { stat: number; df: number; p: number };
  posthoc?: CochranPair[];
  adjust?: PAdjust;
  warnings: string[];
  engine: REngineInfo;
}

const withinFactors = (v: unknown): WithinFactor[] =>
  rList<{ name: string; levels: unknown }>(v).map((f) => ({
    name: String(f.name),
    levels: rList<string>(f.levels),
  }));
const obj = <T>(v: unknown): T | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null;

/** An R htest (ps_htest): an open end of its interval (one-sided) as -Infinity / Infinity, a missing bound as null. */
function htest<T extends HTest>(v: unknown): T | null {
  const h = obj<T>(v);
  if (!h) return null;
  return {
    ...h,
    ...('ciLow' in h ? { ciLow: rBound(h.ciLow) } : {}),
    ...('ciHigh' in h ? { ciHigh: rBound(h.ciHigh) } : {}),
  };
}

/** Effect sizes from R (an open end of a one-sided interval as -Infinity / Infinity; a missing bound as null). */
const effects = (v: unknown): EffectSize[] =>
  rList<Record<string, unknown>>(v).map((e) => ({
    id: String(e.id),
    est: rNum(e.est) ?? NaN,
    ciLow: rBound(e.ciLow),
    ciHigh: rBound(e.ciHigh),
  }));

/** The basic cards' package sets, smallest first; the last has every package their options can need. */
const BASIC_PACKAGES: RPackage[] = [
  'stats',
  'effectsize',
  'emmeans',
  'TOSTER',
  'resampling',
  'basicTests',
];
/** The smallest of the basic cards' package sets with every package of `needs`. */
function basicPackage(...needs: RPackage[]): RPackage {
  const want: readonly string[] = needs.flatMap((k) => R_PACKAGES[k]);
  const has = (k: RPackage, p: string) => (R_PACKAGES[k] as readonly string[]).includes(p);
  return BASIC_PACKAGES.find((k) => want.every((p) => has(k, p))) ?? 'basicTests';
}
/** Whether any resampling option is on (WRS2, boot, coin). */
const resampled = (i: { resampling?: ResamplingOptions | null }) =>
  !!resamplingField(i.resampling, 0).resampling;
/** The R packages of a t-test: TOSTER for an equivalence test, effectsize for effect sizes, the resampling's. */
export const ttestPackage = (
  i: Pick<TTestInput, 'effectSizes' | 'tost' | 'resampling'>,
): RPackage =>
  basicPackage(
    ...(i.tost ? (['TOSTER'] as const) : []),
    ...(i.effectSizes ? (['effectsize'] as const) : []),
    ...(resampled(i) ? (['resampling'] as const) : []),
  );
const effectsPackage = (i: { effectSizes?: boolean }): RPackage =>
  i.effectSizes ? 'effectsize' : 'stats';
/** The request: the named columns only (missing values as null) and the category names of text columns. */
export function testRequest(data: Dataset, kind: string, columns: string[], fields: object) {
  if (data.moments && data.cols.length === 0)
    throw new Error('This test needs raw data; the dataset is a covariance matrix.');
  const names = [...new Set(columns.filter(Boolean))];
  for (const n of names)
    if (!data.names.includes(n)) throw new Error(`“${n}” is not a column of the dataset.`);
  const categories = Object.fromEntries(
    names.filter((c) => data.categories?.[c]).map((c) => [c, data.categories![c]]),
  );
  return { kind, ...fields, categories, data: rColumns(data, names) };
}

const ttestCols = (i: TTestInput) =>
  i.type === 'paired' ? i.pairs.flat() : [...i.vars, i.type === 'independent' ? i.group : ''];
/** A request's fields without the resampling options and seed, then those R reads (when any is on). */
function withResampling<T extends { resampling?: ResamplingOptions | null; seed?: number }>(i: T) {
  const { resampling, seed, ...rest } = i;
  return { ...rest, ...resamplingField(resampling, seed ?? 1234) };
}
export const ttestRequest = (d: Dataset, i: TTestInput) =>
  testRequest(d, 'ttest', ttestCols(i), withResampling(i));
export async function ttestR(d: Dataset, i: TTestInput): Promise<TTestResult> {
  const r = await rCall<Record<string, any>>('ps_ttest', ttestRequest(d, i), ttestPackage(i));
  return {
    ...r,
    groups: r.groups ? rList<string>(r.groups) : null,
    rows: rList<any>(r.rows).map((x) => ({
      ...x,
      variables: rList<string>(x.variables),
      student: htest(x.student),
      welch: htest(x.welch),
      rank: htest(x.rank),
      levene: obj(x.levene),
      shapiro: rList<unknown>(x.shapiro).map((s) => htest(s)),
      descriptives: rList<Desc>(x.descriptives),
      effects: effects(x.effects),
      tost: obj<TostResult>(x.tost),
      resampling: x.resampling
        ? {
            trimmed: rObj<TrimmedTest>(x.resampling.trimmed),
            bootstrap: rObj<BootInterval>(x.resampling.bootstrap),
            permutation: rObj<PermutationTest>(x.resampling.permutation),
          }
        : null,
    })),
    resampling: rObj<ResamplingEcho>(r.resampling),
    warnings: rStrings(r.warnings),
  } as TTestResult;
}
export const ttestScriptR = (d: Dataset, i: TTestInput) =>
  rScript('ps_ttest', ttestRequest(d, i), ttestPackage(i));

/** A request's `emm` field: present only when marginal means are asked for. */
const emmField = (e: EmmOptions | null | undefined, mixed = false, repeated = false) =>
  e ? { emm: emmRequest(e, mixed, repeated) } : {};
export const anovaRequest = (d: Dataset, i: AnovaInput) => {
  const { emm, ...rest } = withResampling(i);
  // (the seed also seeds the bootstrap interval of Kruskal-Wallis's epsilon-squared)
  const fields = { ...rest, ...(i.seed !== undefined ? { seed: i.seed } : {}), ...emmField(emm) };
  return testRequest(d, 'anova', [i.dependent, ...i.factors, ...i.covariates], fields);
};
/** The R packages of an ANOVA: effectsize for effect sizes, emmeans for marginal means, the resampling's. */
export const anovaPackage = (i: AnovaInput) =>
  basicPackage(
    ...(i.effectSizes ? (['effectsize'] as const) : []),
    ...(i.emm ? (['emmeans'] as const) : []),
    ...(resampled(i) ? (['resampling'] as const) : []),
  );
export async function anovaR(d: Dataset, i: AnovaInput): Promise<AnovaResult> {
  const r = await rCall<Record<string, any>>('ps_anova', anovaRequest(d, i), anovaPackage(i));
  return {
    ...r,
    factors: rList<string>(r.factors),
    covariates: rList<string>(r.covariates),
    table: rList<AnovaRow>(r.table),
    shapiro: htest(r.shapiro),
    bartlett: htest(r.bartlett),
    jonckheere: r.jonckheere ? rObj<JonckheereResult>(r.jonckheere) : null,
    welch: htest(r.welch),
    kruskal: htest(r.kruskal),
    tukey: r.tukey ? rList(r.tukey) : null,
    pairwiseRank: r.pairwiseRank ? rList(r.pairwiseRank) : null,
    dunn: r.dunn ? rList(r.dunn) : null,
    cells: rList(r.cells),
    effects: r.effects ? rList<AnovaEffect>(r.effects) : null,
    epsilon2: r.epsilon2 ? effects(r.epsilon2)[0] : null,
    emm: parseEmm(r.emm),
    resampling: r.resampling
      ? {
          ...r.resampling,
          robust: r.resampling.robust ? rList(r.resampling.robust) : null,
          permutation: rObj(r.resampling.permutation),
        }
      : null,
    warnings: rStrings(r.warnings),
  } as AnovaResult;
}
export const anovaScriptR = (d: Dataset, i: AnovaInput) =>
  rScript('ps_anova', anovaRequest(d, i), anovaPackage(i));

export const rmAnovaRequest = (d: Dataset, i: RmAnovaInput) => {
  const { emm, ...rest } = i;
  return testRequest(d, 'rmanova', rmColumns(i), { ...rest, ...emmField(emm, false, true) });
};
/** The R packages of a repeated-measures request: car for several between factors, emmeans for marginal means. */
function rmPackage(i: RmAnovaInput) {
  const car = !!i.moreBetween?.length;
  if (i.emm) return car ? 'carEmmeans' : 'emmeans';
  return car ? 'car' : 'stats';
}
export async function rmAnovaR(d: Dataset, i: RmAnovaInput): Promise<RmAnovaResult> {
  const r = await rCall<Record<string, any>>('ps_rmanova', rmAnovaRequest(d, i), rmPackage(i));
  return {
    ...r,
    levels: rList<string>(r.levels),
    within: rList<RmRow>(r.within),
    betweenTable: rList<RmRow>(r.betweenTable),
    corrected: rList(r.corrected),
    friedman: htest(r.friedman),
    page: r.page ? rObj<PageResult>(r.page) : null,
    ...(r.conover ? { conover: rList(r.conover) } : {}),
    cells: rList(r.cells),
    posthoc: rList(r.posthoc),
    sphericity: obj(r.sphericity),
    ...(r.multivariate
      ? {
          multivariate: rList<any>(r.multivariate).map((t) => ({
            test: String(t.test),
            rows: rList(t.rows),
          })),
        }
      : {}),
    ...(r.friedmanTable ? { friedmanTable: rList(r.friedmanTable) } : {}),
    ...(r.betweenFactors
      ? { betweenFactors: rList<string>(r.betweenFactors), ssType: 'II' as const }
      : {}),
    ...(r.factors
      ? {
          factors: withinFactors(r.factors),
          sphericityTable: rList<RmSphericity>(r.sphericityTable),
        }
      : {}),
    emm: parseEmm(r.emm),
    warnings: rStrings(r.warnings),
  } as RmAnovaResult;
}
export const rmAnovaScriptR = (d: Dataset, i: RmAnovaInput) =>
  rScript('ps_rmanova', rmAnovaRequest(d, i), rmPackage(i));

export const manovaRequest = (d: Dataset, i: ManovaInput) =>
  testRequest(d, 'manova', [...i.dependents, ...i.factors], i);
/** Type III MANOVA's SSCP matrices come from car::Anova; type I is base R. */
export const manovaPackage = (i: ManovaInput) => (i.ssType === 'III' ? 'car' : 'stats');
export async function manovaR(d: Dataset, i: ManovaInput): Promise<ManovaResult> {
  const r = await rCall<Record<string, any>>('ps_manova', manovaRequest(d, i), manovaPackage(i));
  return {
    ...r,
    dependents: rList<string>(r.dependents),
    factors: rList<string>(r.factors),
    tests: rList<any>(r.tests).map((t) => ({ test: String(t.test), rows: rList(t.rows) })),
    warnings: rStrings(r.warnings),
  } as ManovaResult;
}
export const manovaScriptR = (d: Dataset, i: ManovaInput) =>
  rScript('ps_manova', manovaRequest(d, i), manovaPackage(i));

export const correlationRequest = (d: Dataset, i: CorrelationInput) =>
  testRequest(d, 'correlation', i.vars, withResampling(i));
/**
 * The R packages of correlations: lavaan for polychoric (no equivalence tests or resampling); otherwise TOSTER for
 * equivalence tests, boot and coin for the resampling.
 */
export const correlationPackage = (
  i: Pick<CorrelationInput, 'method' | 'tostBound' | 'resampling'>,
): RPackage => {
  if (i.method === 'polychoric') return 'lavaan';
  return basicPackage(
    ...(i.tostBound !== undefined ? (['TOSTER'] as const) : []),
    ...(resampled(i) ? (['resampling'] as const) : []),
  );
};
export async function correlationR(d: Dataset, i: CorrelationInput): Promise<CorrelationResult> {
  const r = await rCall<Record<string, any>>(
    'ps_correlation',
    correlationRequest(d, i),
    correlationPackage(i),
  );
  return {
    ...r,
    vars: rList<string>(r.vars),
    pairs: rList<CorrelationPair>(r.pairs),
    ...(r.method === 'polychoric'
      ? { ordinal: rStrings(r.ordinal), normality: rList<CorrelationNormality>(r.normality) }
      : {}),
    resampling: rObj<ResamplingEcho>(r.resampling),
    warnings: rStrings(r.warnings),
  } as CorrelationResult;
}
export const correlationScriptR = (d: Dataset, i: CorrelationInput) =>
  rScript('ps_correlation', correlationRequest(d, i), correlationPackage(i));

export const contingencyRequest = (d: Dataset, i: ContingencyInput) =>
  testRequest(d, 'contingency', [i.rows, i.columns, i.counts], i);
export async function contingencyR(d: Dataset, i: ContingencyInput): Promise<ContingencyResult> {
  const r = await rCall<Record<string, any>>(
    'ps_contingency',
    contingencyRequest(d, i),
    effectsPackage(i),
  );
  const mat = (m: unknown) => rList<unknown>(m).map((row) => rList<number>(row));
  return {
    ...r,
    rowLevels: rList<string>(r.rowLevels),
    colLevels: rList<string>(r.colLevels),
    counts: mat(r.counts),
    expected: mat(r.expected),
    yates: htest(r.yates),
    fisher: htest(r.fisher),
    phi: r.phi ?? null,
    oddsRatio: obj(r.oddsRatio),
    effects: r.effects ? effects(r.effects) : null,
    ...(r.paired ? { paired: parsePaired(r.paired) } : {}),
    warnings: rStrings(r.warnings),
  } as ContingencyResult;
}
/** The paired tests from R's JSON. */
function parsePaired(raw: Record<string, any>): PairedTests {
  return {
    levels: rList<string>(raw.levels),
    counts: rList<unknown>(raw.counts).map((row) => rList<number>(row)),
    mcnemar: htest(raw.mcnemar),
    mcnemarCorrected: htest(raw.mcnemarCorrected),
    exact: obj(raw.exact),
    bowker: obj(raw.bowker),
  };
}
export const contingencyScriptR = (d: Dataset, i: ContingencyInput) =>
  rScript('ps_contingency', contingencyRequest(d, i), effectsPackage(i));

export const freqTestRequest = (d: Dataset, i: FreqTestInput) =>
  testRequest(d, 'freqtest', i.type === 'cochran' ? (i.vars ?? []) : [i.variable], i);
export async function freqTestR(d: Dataset, i: FreqTestInput): Promise<FreqTestResult> {
  const r = await rCall<Record<string, any>>('ps_freqtest', freqTestRequest(d, i), 'stats');
  const mult = obj<Record<string, unknown>>(r.multinomial);
  return {
    ...r,
    levels: rList<string>(r.levels),
    counts: rList<number>(r.counts),
    binomial: r.binomial
      ? rList(r.binomial).map((h) => htest<HTest & { proportion: number }>(h)!)
      : null,
    testValue: r.testValue ?? null,
    multinomial: mult ? { ...mult, expected: rList<number>(mult.expected) } : null,
    ...(r.cochran
      ? {
          vars: rList<string>(r.vars),
          proportions: rList<number>(r.proportions),
          posthoc: rList<CochranPair>(r.posthoc),
        }
      : {}),
    warnings: rStrings(r.warnings),
  } as FreqTestResult;
}
export const freqTestScriptR = (d: Dataset, i: FreqTestInput) =>
  rScript('ps_freqtest', freqTestRequest(d, i), 'stats');

/** Kappa of an agreement table: the two raters' categories as rows and columns, one row per cell with its count or proportion (`counts`); proportions scaled to `nObs` subjects. */
export interface KappaTable {
  rows: string;
  columns: string;
  counts: string;
  nObs?: number;
}
/**
 * `kappaTable`: kappa from an agreement table rather than two raters' columns (`vars`). `kappaWeights` of the weighted kappa:
 * squared distances (psych's default), linear, or `weightMatrix` (one row per category of the first rater; a zero
 * diagonal: disagreement weights).
 */
export interface ReliabilityInput {
  type: 'scale' | 'icc' | 'kappa' | 'blandaltman' | 'fleiss' | 'kripp' | 'kendallw' | 'gwet';
  vars: string[];
  confidence: number;
  kappaTable?: KappaTable;
  kappaWeights?: 'squared' | 'linear' | 'custom';
  weightMatrix?: number[][];
  /** Scale: Bayesian reliability with credible intervals (Bayesrel::strel), seeded. */
  bayes?: true;
  /** Scale, Bayesian: also the greatest lower bound (slow: one glb per posterior draw). */
  bayesGlb?: true;
  /**
   * Scale: the glb exact, of the covariance matrix (the solution of its semidefinite problem; Bayesian: of each
   * posterior draw). 'fa' or absent: psych's factor-analytic estimate (glb.fa, of the correlation matrix; Bayesrel's
   * own). New cards choose 'exact'; cards saved before the choice have none and keep psych's.
   */
  glbMethod?: 'exact' | 'fa';
  /** Scale, Bayesian: iterations per chain (absent: Bayesrel's 1000) and the seed. */
  iterations?: number;
  seed?: number;
  /** Krippendorff's alpha: the level of measurement (absent: nominal). */
  krippLevel?: KrippLevel;
  /** Krippendorff's alpha: bootstrap samples over the subjects (absent: 1000; 0: no interval), seeded by `seed`. */
  bootstrap?: number;
  /** Gwet's coefficient: unweighted (AC1) or weighted (AC2; irrCAC's weights). Absent: unweighted. */
  gwetWeights?: GwetWeights;
  /** Gwet's mode: the chance-corrected coefficient (absent: Gwet's AC), each with Gwet's standard error (irrCAC). */
  gwetCoefficient?: GwetCoefficient;
  /** Gwet's mode: the variance with n (Gwet 2008, eqs. 43–46); absent: n − 1 (eq. 39, irrCAC). */
  gwetVariance?: 'n';
  /** Bland–Altman: the limits at 1.96 SD (absent; Bland & Altman 1999) or 2 SD (Bland & Altman 1986). */
  limitMultiplier?: 2;
}
/** irrCAC's weights for Gwet's AC2 (unweighted: AC1). */
export type GwetWeights = 'unweighted' | 'linear' | 'quadratic' | 'ordinal';
/** irrCAC's chance-corrected coefficients: Gwet's AC, Cohen's / Conger's κ, Scott's π / Fleiss' κ, Brennan–Prediger. */
export type GwetCoefficient = 'ac' | 'conger' | 'fleiss' | 'bp';
/**
 * Gwet's AC1 / AC2 (irrCAC): the coefficient from the agreement `pa` and chance agreement `pe`, irrCAC's standard
 * error (5 decimals), the interval (coefficient ± t(n − 1) SE, at most 1) and the one-sided p of AC > 0.
 */
export interface GwetResult {
  name: string;
  weights: string;
  value: number;
  pa: number;
  pe: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  p: number;
  ratings: number;
  /** The variance's divisor: n − 1 (eq. 39, irrCAC) or n (Gwet 2008, eqs. 43–46). */
  variance?: 'n1' | 'n';
}
/** The levels of measurement of Krippendorff's alpha. */
export const KRIPP_LEVELS = ['nominal', 'ordinal', 'interval', 'ratio'] as const;
export type KrippLevel = (typeof KRIPP_LEVELS)[number];
/** Fleiss' kappa (z test of kappa = 0) and Conger's exact kappa. */
export interface FleissResult {
  kappa: number;
  z: number;
  p: number;
  exact: number;
}
/** Krippendorff's alpha, with the bootstrap interval and the shares of bootstrap alphas below .667 and .8. */
export interface KrippResult {
  alpha: number;
  level: KrippLevel;
  pairable: number;
  bootstrap: number;
  seed?: number | null;
  ciLow?: number | null;
  ciHigh?: number | null;
  below667?: number | null;
  below800?: number | null;
}
/** Kendall's W without and with the correction for ties: chi-square on n - 1 degrees of freedom. */
export interface KendallRow {
  corrected: boolean;
  w: number;
  chisq: number;
  df: number;
  p: number;
}

/** A Bayesian reliability coefficient: posterior mean, credible interval, R-hat and effective sample size. */
export interface BayesReliability {
  estimate: 'alpha' | 'lambda2' | 'glb' | 'omega';
  mean: number;
  low: number;
  high: number;
  rhat: number;
  ess: number;
}

/** Bayesrel's posterior summaries and how they were sampled. */
export interface BayesReliabilityResult {
  estimates: BayesReliability[];
  interval: number;
  iterations: number;
  burnin: number;
  chains: number;
  seed: number;
  /** Bayesrel's version. */
  version: string;
}
export const reliabilityColumns = (i: Pick<ReliabilityInput, 'type' | 'vars' | 'kappaTable'>) =>
  i.type === 'kappa' && i.kappaTable
    ? [i.kappaTable.rows, i.kappaTable.columns, i.kappaTable.counts].filter(Boolean)
    : i.vars;
export interface ReliabilityResult {
  type: ReliabilityInput['type'];
  vars: string[];
  n: number;
  confidence: number;
  alpha?: number;
  stdAlpha?: number;
  averageR?: number;
  omegaTotal?: number;
  glb?: number;
  mean?: number;
  sd?: number;
  /** Scale: the SD of the scale score (the item mean) and the standard error of measurement, SD * sqrt(1 - reliability). */
  scoreSd?: number;
  sem?: { alpha: number; omega: number; glb: number };
  /** Scale: how the glb was computed (absent in results from before the choice: psych's estimate). */
  glbMethod?: 'exact' | 'fa';
  items?: { item: string; alphaIfDropped: number; itemRest: number; mean: number; sd: number }[];
  icc?: {
    type: string;
    icc: number;
    f: number;
    df1: number;
    df2: number;
    p: number;
    ciLow: number;
    ciHigh: number;
    /** SD * sqrt(1 - ICC): the SD of all ratings (single rater) or of the subjects' means (k raters). */
    sem?: number;
  }[];
  /** ICC: the SD of all ratings and the SD of the subjects' mean ratings. */
  sdSingle?: number;
  sdMean?: number;
  kappa?: { est: number; ciLow: number; ciHigh: number };
  weighted?: { est: number; ciLow: number; ciHigh: number };
  categories?: number;
  bias?: number;
  lower?: number;
  upper?: number;
  biasCiLow?: number;
  biasCiHigh?: number;
  /** Bland–Altman: the intervals of the two limits (Bland & Altman 1986, standard error about √(3s²/n)). */
  lowerCi?: [number, number];
  upperCi?: [number, number];
  limitMultiplier?: number;
  points?: { mean: number[]; diff: number[] };
  /** Kappa of an agreement table: the categories and the table (scaled to the number of subjects), the weights. */
  table?: boolean;
  levels?: string[];
  counts?: number[][];
  weights?: ReliabilityInput['kappaWeights'];
  /** Scale: Bayesian reliability (Bayesrel), when asked for. */
  bayes?: BayesReliabilityResult;
  /** Several raters: the number of raters (columns). */
  raters?: number;
  fleiss?: FleissResult;
  fleissCategories?: { category: string; kappa: number; z: number; p: number }[];
  kripp?: KrippResult;
  kendall?: KendallRow[];
  gwet?: GwetResult;
  warnings: string[];
  engine: REngineInfo;
}
export const reliabilityRequest = (d: Dataset, i: ReliabilityInput) =>
  testRequest(d, 'reliability', reliabilityColumns(i), i);
/** The R packages of a reliability analysis: base R (Bland–Altman), psych, or psych with Bayesrel. */
function reliabilityPackage(
  i: ReliabilityInput,
): 'stats' | 'psych' | 'Bayesrel' | 'irr' | 'irrCAC' {
  if (i.type === 'blandaltman') return 'stats';
  if (i.type === 'gwet') return 'irrCAC';
  if (i.type === 'fleiss' || i.type === 'kripp' || i.type === 'kendallw') return 'irr';
  if (i.type === 'scale' && i.bayes) return 'Bayesrel';
  return 'psych';
}

/** Bayesrel's summaries from R's JSON. */
function parseBayesReliability(raw: unknown): BayesReliabilityResult | undefined {
  const b = obj<Record<string, unknown>>(raw);
  if (!b) return undefined;
  return {
    estimates: rList<BayesReliability>(b.estimates),
    interval: Number(b.interval),
    iterations: Number(b.iterations),
    burnin: Number(b.burnin),
    chains: Number(b.chains),
    seed: Number(b.seed),
    version: String(b.version ?? ''),
  };
}

export async function reliabilityR(d: Dataset, i: ReliabilityInput): Promise<ReliabilityResult> {
  const r = await rCall<Record<string, any>>(
    'ps_reliability',
    reliabilityRequest(d, i),
    reliabilityPackage(i),
  );
  const bayes = parseBayesReliability(r.bayes);
  const pts = obj<{ mean: unknown; diff: unknown }>(r.points);
  return {
    ...r,
    vars: rList<string>(r.vars),
    ...(r.items ? { items: rList(r.items) } : {}),
    ...(r.icc ? { icc: rList(r.icc) } : {}),
    ...(pts ? { points: { mean: rList<number>(pts.mean), diff: rList<number>(pts.diff) } } : {}),
    ...(r.table
      ? {
          levels: rList<string>(r.levels),
          counts: rList<unknown>(r.counts).map((x) => rList<number>(x)),
        }
      : {}),
    ...(bayes ? { bayes } : {}),
    ...(r.fleissCategories ? { fleissCategories: rList(r.fleissCategories) } : {}),
    ...(r.kendall ? { kendall: rList<KendallRow>(r.kendall) } : {}),
    warnings: rStrings(r.warnings),
  } as ReliabilityResult;
}
export const reliabilityScriptR = (d: Dataset, i: ReliabilityInput) =>
  rScript('ps_reliability', reliabilityRequest(d, i), reliabilityPackage(i));

// ---- Bayesian tests (R/bayes.R): JASP's default priors

export interface Posterior {
  median: number;
  low: number;
  high: number;
}
/** BF10 over prior widths (robustness check) and as the cases accumulate in row order (sequential analysis). */
export interface BayesCurves {
  robustness?: { widths: number[]; bf10: (number | null)[] } | null;
  sequential?: { n: number[]; bf10: (number | null)[] } | null;
}
export interface BTTestInput {
  type: TTestInput['type'];
  vars: string[];
  pairs: [string, string][];
  group: string;
  testValue: number;
  alternative: Alternative;
  priorWidth: number;
  seed: number;
  iterations: number;
  confidence: number;
  robustness?: boolean;
  sequential?: boolean;
  /** The prior on δ: Cauchy (JZS, default) or normal with SD r (Rouder et al. 2009's scaled-information prior). */
  prior?: 'cauchy' | 'normal';
}
export interface BTTestResult {
  type: BTTestInput['type'];
  alternative: Alternative;
  testValue: number;
  priorWidth: number;
  prior?: 'normal';
  confidence: number;
  seed: number;
  iterations: number;
  groups: string[] | null;
  rows: ({ label: string; bf10: number; error: number; delta: Posterior } & BayesCurves)[];
  warnings: string[];
  engine: REngineInfo;
}
export interface BCorrelationInput {
  vars: string[];
  /** The prior on ρ: BayesFactor's stretched beta (JASP; default), or the JZS test of Wetzels & Wagenmakers (2012),
   * a Cauchy prior of scale `priorWidth` on the standardised slope, two-sided, with a Bayes factor only. */
  prior?: 'stretchedbeta' | 'jzs';
  /** Control variables (JZS only): partial correlations. */
  controls?: string[];
  alternative: Alternative;
  priorWidth: number;
  seed: number;
  iterations: number;
  confidence: number;
  robustness?: boolean;
  sequential?: boolean;
}
export interface BCorrelationResult {
  alternative: Alternative;
  priorWidth: number;
  prior?: 'jzs';
  controls?: string[];
  confidence: number;
  seed: number;
  iterations: number;
  vars: string[];
  pairs: ({
    a: string;
    b: string;
    r: number;
    n: number;
    bf10: number;
    error: number;
    /** (none under the JZS prior) */
    rho: Posterior | null;
  } & BayesCurves)[];
  warnings: string[];
  engine: REngineInfo;
}
/**
 * `prior`: beta(a, b) on the proportion (closed form; the default), or BayesFactor's proportionBF prior, logistic on the
 * log odds with scale `priorScale` (r), its posterior sampled (`seed`, `iterations`).
 */
export interface BBinomialInput {
  variable: string;
  testValue: number;
  alternative: Alternative;
  priorA: number;
  priorB: number;
  confidence: number;
  prior?: 'beta' | 'logistic';
  priorScale?: number;
  seed?: number;
  iterations?: number;
}
export interface BBinomialResult {
  variable: string;
  levels: string[];
  counts: number[];
  n: number;
  alternative: Alternative;
  testValue: number;
  priorA: number;
  priorB: number;
  confidence: number;
  prior?: 'beta' | 'logistic';
  priorScale?: number;
  seed?: number;
  iterations?: number;
  rows: { bf10: number; median: number; low: number; high: number; error?: number }[];
  warnings: string[];
  engine: REngineInfo;
}

/** The curves of a row as arrays (R returns a length-one vector as a number). */
const curves = <T extends Record<string, any>>(x: T): T => ({
  ...x,
  robustness: x.robustness
    ? { widths: rList<number>(x.robustness.widths), bf10: rList<number | null>(x.robustness.bf10) }
    : null,
  sequential: x.sequential
    ? { n: rList<number>(x.sequential.n), bf10: rList<number | null>(x.sequential.bf10) }
    : null,
});
export const bttestRequest = (d: Dataset, i: BTTestInput) =>
  testRequest(
    d,
    'bttest',
    i.type === 'paired' ? i.pairs.flat() : [...i.vars, i.type === 'independent' ? i.group : ''],
    i,
  );
export async function bttestR(d: Dataset, i: BTTestInput): Promise<BTTestResult> {
  const r = await rCall<Record<string, any>>('ps_bttest', bttestRequest(d, i), 'BayesFactor');
  return {
    ...r,
    groups: r.groups ? rList<string>(r.groups) : null,
    rows: rList<any>(r.rows).map(curves),
    warnings: rStrings(r.warnings),
  } as BTTestResult;
}
export const bttestScriptR = (d: Dataset, i: BTTestInput) =>
  rScript('ps_bttest', bttestRequest(d, i), 'BayesFactor');

export const bcorrelationRequest = (d: Dataset, i: BCorrelationInput) => {
  const jzs = i.prior === 'jzs';
  const { prior: _p, controls: _c, ...rest } = i;
  const controls = jzs ? (i.controls ?? []) : [];
  return testRequest(d, 'bcorrelation', [...i.vars, ...controls], {
    ...rest,
    ...(jzs ? { prior: 'jzs' as const, controls } : {}),
  });
};
export async function bcorrelationR(d: Dataset, i: BCorrelationInput): Promise<BCorrelationResult> {
  const r = await rCall<Record<string, any>>(
    'ps_bcorrelation',
    bcorrelationRequest(d, i),
    'BayesFactor',
  );
  return {
    ...r,
    vars: rList<string>(r.vars),
    ...(r.prior === 'jzs' ? { prior: 'jzs' as const, controls: rStrings(r.controls) } : {}),
    pairs: rList<any>(r.pairs).map(curves),
    warnings: rStrings(r.warnings),
  } as BCorrelationResult;
}
export const bcorrelationScriptR = (d: Dataset, i: BCorrelationInput) =>
  rScript('ps_bcorrelation', bcorrelationRequest(d, i), 'BayesFactor');

export const bbinomialRequest = (d: Dataset, i: BBinomialInput) =>
  testRequest(d, 'bbinomial', [i.variable], i);
export async function bbinomialR(d: Dataset, i: BBinomialInput): Promise<BBinomialResult> {
  const r = await rCall<Record<string, any>>(
    'ps_bbinomial',
    bbinomialRequest(d, i),
    i.prior === 'logistic' ? 'BayesFactor' : 'stats',
  );
  return {
    ...r,
    levels: rList<string>(r.levels),
    counts: rList<number>(r.counts),
    rows: rList(r.rows),
    warnings: rStrings(r.warnings),
  } as BBinomialResult;
}
export const bbinomialScriptR = (d: Dataset, i: BBinomialInput) =>
  rScript('ps_bbinomial', bbinomialRequest(d, i), i.prior === 'logistic' ? 'BayesFactor' : 'stats');

/** `covariateInteractions`: with interactions, the covariates enter the factorial too (factor × covariate, covariate × covariate). */
export interface BAnovaInput {
  dependent: string;
  factors: string[];
  covariates: string[];
  interactions: boolean;
  priorFixed: number;
  priorCovariates: number;
  seed: number;
  iterations: number;
  covariateInteractions?: boolean;
}
export interface BAnovaResult {
  dependent: string;
  factors: string[];
  covariates: string[];
  n: number;
  covariateInteractions?: boolean;
  priorFixed: number;
  priorCovariates: number;
  seed: number;
  iterations: number;
  models: BayesModel[];
  effects: BayesEffect[];
  warnings: string[];
  engine: REngineInfo;
}
export interface BContingencyInput {
  rows: string;
  columns: string;
  counts: string;
  sampling: 'poisson' | 'jointMulti' | 'indepRows' | 'indepCols' | 'hypergeom';
  priorConcentration: number;
}
export interface BContingencyResult {
  rows: string;
  columns: string;
  rowLevels: string[];
  colLevels: string[];
  counts: number[][];
  n: number;
  sampling: BContingencyInput['sampling'];
  priorConcentration: number;
  bf10: number;
  error: number;
  warnings: string[];
  engine: REngineInfo;
}

export const banovaRequest = (d: Dataset, i: BAnovaInput) =>
  testRequest(d, 'banova', [i.dependent, ...i.factors, ...i.covariates], i);
export async function banovaR(d: Dataset, i: BAnovaInput): Promise<BAnovaResult> {
  const r = await rCall<Record<string, any>>('ps_banova', banovaRequest(d, i), 'BayesFactor');
  return {
    ...r,
    factors: rList<string>(r.factors),
    covariates: rList<string>(r.covariates),
    models: rList<any>(r.models).map((m) => ({ ...m, terms: rList<string>(m.terms) })),
    effects: rList(r.effects),
    warnings: rStrings(r.warnings),
  } as BAnovaResult;
}
export const banovaScriptR = (d: Dataset, i: BAnovaInput) =>
  rScript('ps_banova', banovaRequest(d, i), 'BayesFactor');

export const bcontingencyRequest = (d: Dataset, i: BContingencyInput) =>
  testRequest(d, 'bcontingency', [i.rows, i.columns, i.counts], i);
export async function bcontingencyR(d: Dataset, i: BContingencyInput): Promise<BContingencyResult> {
  const r = await rCall<Record<string, any>>(
    'ps_bcontingency',
    bcontingencyRequest(d, i),
    'BayesFactor',
  );
  return {
    ...r,
    rowLevels: rList<string>(r.rowLevels),
    colLevels: rList<string>(r.colLevels),
    counts: rList<unknown>(r.counts).map((x) => rList<number>(x)),
    warnings: rStrings(r.warnings),
  } as BContingencyResult;
}
export const bcontingencyScriptR = (d: Dataset, i: BContingencyInput) =>
  rScript('ps_bcontingency', bcontingencyRequest(d, i), 'BayesFactor');

/** A model comparison (null model first), with inclusion Bayes factors. */
export interface BayesModel {
  model: string;
  terms: string[];
  bf10: number;
  error: number;
  prior: number;
  posterior: number;
  bfM: number;
  r2?: number;
}
export interface BayesEffect {
  effect: string;
  priorInclusion: number;
  posteriorInclusion: number;
  bfInclusion: number;
}
/** As RmAnovaInput: one within factor (`levels`), or several (`factors`, `cells`). */
export interface BRmAnovaInput {
  levels: string[];
  factorName: string;
  between: string;
  priorFixed: number;
  priorRandom: number;
  seed: number;
  iterations: number;
  factors?: WithinFactor[];
  cells?: string[];
}
export interface BRmAnovaResult {
  factorName: string;
  levels: string[];
  between: string;
  n: number;
  factors?: WithinFactor[];
  priorFixed: number;
  priorRandom: number;
  seed: number;
  iterations: number;
  models: BayesModel[];
  effects: BayesEffect[];
  warnings: string[];
  engine: REngineInfo;
}
export interface BRegressionInput {
  outcome: string;
  predictors: string[];
  priorWidth: number;
  modelPrior: 'uniform' | 'betabinomial';
  seed: number;
  iterations: number;
  confidence: number;
}
export interface BRegressionResult {
  outcome: string;
  predictors: string[];
  n: number;
  priorWidth: number;
  modelPrior: BRegressionInput['modelPrior'];
  confidence: number;
  seed: number;
  iterations: number;
  models: BayesModel[];
  effects: BayesEffect[];
  best: string;
  coefficients: { term: string; mean: number; sd: number; low: number; high: number }[];
  warnings: string[];
  engine: REngineInfo;
}
const comparison = (r: Record<string, any>) => ({
  models: rList<any>(r.models).map((m) => ({ ...m, terms: rList<string>(m.terms) })),
  effects: rList<BayesEffect>(r.effects),
});

export const brmanovaRequest = (d: Dataset, i: BRmAnovaInput) =>
  testRequest(d, 'brmanova', rmColumns(i), i);
export async function brmanovaR(d: Dataset, i: BRmAnovaInput): Promise<BRmAnovaResult> {
  const r = await rCall<Record<string, any>>('ps_brmanova', brmanovaRequest(d, i), 'BayesFactor');
  return {
    ...r,
    levels: rList<string>(r.levels),
    ...(r.factors ? { factors: withinFactors(r.factors) } : {}),
    ...comparison(r),
    warnings: rStrings(r.warnings),
  } as BRmAnovaResult;
}
export const brmanovaScriptR = (d: Dataset, i: BRmAnovaInput) =>
  rScript('ps_brmanova', brmanovaRequest(d, i), 'BayesFactor');

export const bregressionRequest = (d: Dataset, i: BRegressionInput) =>
  testRequest(d, 'bregression', [i.outcome, ...i.predictors], i);
export async function bregressionR(d: Dataset, i: BRegressionInput): Promise<BRegressionResult> {
  const r = await rCall<Record<string, any>>(
    'ps_bregression',
    bregressionRequest(d, i),
    'BayesFactor',
  );
  return {
    ...r,
    predictors: rList<string>(r.predictors),
    ...comparison(r),
    coefficients: rList(r.coefficients),
    warnings: rStrings(r.warnings),
  } as BRegressionResult;
}
export const bregressionScriptR = (d: Dataset, i: BRegressionInput) =>
  rScript('ps_bregression', bregressionRequest(d, i), 'BayesFactor');
