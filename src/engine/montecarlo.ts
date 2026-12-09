// Monte Carlo simulation studies: power / sample-size planning and estimator
// comparisons. Data are drawn from a population model (population.ts); every
// replication is estimated by each requested estimator, and per parameter we
// report mean estimate, bias, relative bias, empirical SD, RMSE, CI coverage,
// mean CI width, power (rejection rate; the Type I error rate when the true
// value is 0) and the share of inadmissible solutions.
//
// Replications are split into ranges for parallel workers. Replication r at
// sample size n always uses the same seed, so results do not depend on how
// the work was split.

import { runRange, sampleSeed } from './bootstrap';
import { estimateCb, type CbEstimator, type CbFit } from './cbsem';
import {
  bootTests,
  constructFlips,
  correctedDraws,
  DEFAULT_INFERENCE,
  MC_TESTS,
  type McInference,
  type McTest,
} from './mcInference';
import { mcIndirect } from './mcci';
import { regressionFit, tCrit } from './mcRegression';
import {
  fitMeasureOf,
  fitRuleOf,
  MC_FIT_INDICES,
  MC_RMSEA_TESTS,
  poorFit,
  type McFitRule,
} from './mcFitIndices';
import {
  CB_ONLY_RULES,
  failsCutoff,
  PLS_ONLY_RULES,
  validityValues,
  type McValidityRule,
} from './mcValidity';
import { hasNonlinearTerms, plscProblems, preparePls } from './pls';
import {
  buildPopulation,
  compositeReliability,
  generateData,
  idealReliability,
  interactionTerm,
  populationValidityInputs,
  specFromPopulation,
  unitReliability,
  withPathValues,
  type Population,
  type PopulationSpec,
} from './population';
import {
  bandwidthNrd0,
  corStd,
  densityAt,
  mulberry32,
  qnorm,
  sd as sampleSdOf,
  standardize,
  tTestP,
  zCrit,
} from './stats';
import {
  DEFAULT_OPTIONS,
  type Dataset,
  type Mode,
  type ModelSpec,
  type WeightingScheme,
} from './types';

export type McEstimator =
  | {
      id: string;
      method: 'pls';
      consistent: boolean;
      /** Outer mode of every construct (unit: sum scores); omitted: factors mode A, composites mode B. */
      mode?: Mode;
      /** Inner weighting scheme; omitted: path. */
      scheme?: WeightingScheme;
      /** GSCA: generalized structured component analysis (Hwang & Takane 2004), cSEM only; omitted: PLS. */
      approach?: 'GSCA';
    }
  /**
   * `ordinal`: with ordinal indicators, the categories analysed as ordinal (polychoric correlations, lavaan's
   * ordered; ULS becomes ULSMV, Rhemtulla et al.'s cat-LS; WLS full WLS); omitted: WLSMV ordinal, the others take
   * the category numbers as continuous (R engine only).
   */
  | { id: string; method: 'cb'; estimator: CbEstimator; ordinal?: boolean }
  /** Regression on unit-weighted composites (dr: disattenuated), OLS t tests (mcRegression.ts). */
  | { id: string; method: 'regression'; dr: boolean };

export interface McDesign {
  population: PopulationSpec;
  estimators: McEstimator[];
  sampleSizes: number[];
  replications: number;
  seed: number;
  alpha: number;
  /** Bootstrap samples per replication for PLS inference (0 = point estimates only). */
  bootSamples: number;
  /** Monte Carlo draws per replication for CB indirect-effect CIs. */
  mcDraws: number;
  /** Bootstrap inference: sign-change correction and the interval (percentile and none when omitted). */
  inference?: McInference;
  /** Missing values put into every replication (none when omitted or the rate is 0). */
  missing?: McMissing;
  /** Ordinal indicators: every indicator cut into categories (continuous when omitted). */
  ordinal?: McOrdinal;
  /** CB-SEM estimators also report each indicator's standardised loading (off when omitted). */
  loadings?: boolean;
  /** CB-SEM fit also tested by RMSEA against .05 and .10 and by its 90% CI's bounds (Chen et al. 2008; off when omitted). */
  rmseaTests?: boolean;
  /** CB-SEM: every factor's variance fixed at 1 (lavaan std.lv) instead of its first loading (R engine only). */
  stdLv?: boolean;
  /** Improper solutions (lavaan's post.check: a negative variance, a correlation above 1) counted but left out of the summaries (kept when omitted). */
  excludeImproper?: boolean;
  /**
   * CB-SEM estimators report the measurement checks too, with their tests of each factor correlation
   * (mcValidity.ts; off when omitted).
   */
  cbChecks?: boolean;
  /**
   * PLS and PLSc estimate every construct as a common factor (mode A; PLSc corrects every one), whatever the
   * population's; CB-SEM always does. As Sarstedt et al. (2016) estimated their composite population (off when omitted).
   */
  factorModel?: boolean;
  /**
   * Two groups (Qureshi & Compeau 2009): each replication draws n cases from the population and n from a second
   * group with these path values (the same constructs, indicators and loadings), and every estimator tests the
   * difference of each path between the groups: PLS by the pooled-SE t test on its bootstrap SEs (Chin 2000),
   * CB-SEM by a 1-df χ² difference test of a lavaan multigroup model (R engine only).
   */
  groups?: McGroups;
  /** A sample-size plan (the guided flow, samplePlan.ts): its focal hypotheses also give a joint-power row. */
  plan?: McPlan;
  /**
   * Parcels (Bandalos 2002): every CB-SEM estimator also estimates the model on each parceling, the parceled
   * constructs measured by the means of groups of their items, as further rows `estimator · label` (R engine only).
   */
  parcelings?: McParceling[];
}

/** One way of parceling: per construct, its items' groups (each item in at most one group of its own construct). */
export interface McParceling {
  label: string;
  parcels: { construct: string; groups: string[][] }[];
}

/** An estimator as run: on the items, or (CB-SEM) on a parceling's parcels, named `estimator · label`. */
export type McRun = McEstimator & { parcels?: McParceling['parcels'] };

/** The estimators as run: each on the items, then each CB-SEM estimator on each parceling. */
export function estimatorRuns(design: McDesign): McRun[] {
  const cb = design.estimators.filter((e) => e.method === 'cb');
  return [
    ...design.estimators,
    ...(design.parcelings ?? []).flatMap((p) =>
      cb.map((e) => ({ ...e, id: `${e.id} · ${p.label}`, parcels: p.parcels })),
    ),
  ];
}

/** Why a design's parcelings cannot be estimated (null: they can). */
export function parcelingError(design: McDesign): string | null {
  for (const p of design.parcelings ?? []) {
    for (const { construct, groups } of p.parcels) {
      const c = design.population.constructs.find((x) => x.name === construct && !x.omitted);
      if (!c) return `Parceling “${p.label}” names an unknown construct “${construct}”.`;
      const items = groups.flat();
      if (!groups.length || groups.some((g) => !g.length))
        return `Parceling “${p.label}”: every parcel of ${construct} needs an item.`;
      if (new Set(items).size !== items.length || items.some((i) => !c.indicators.includes(i)))
        return `Parceling “${p.label}”: the parcels of ${construct} must be distinct items of ${construct}.`;
    }
  }
  return null;
}

/**
 * A sample-size plan: the hypotheses that must come out significant (parameter keys), the power wanted, and how
 * the sample sizes are chosen ('auto': a coarse grid from minN to maxN, then a finer one where power crosses the
 * target; 'fixed': design.sampleSizes as given).
 */
export interface McPlan {
  focal: string[];
  target: number;
  search: 'auto' | 'fixed';
  minN: number;
  maxN: number;
}

export interface McGroups {
  /** The second group's value of each population path (missing: the same as the first group's). */
  paths: { from: string; to: string; value: number }[];
}

/** The second group's population: the first's with the group's path values. */
export const groupPopulation = (design: McDesign): PopulationSpec =>
  withPathValues(design.population, design.groups?.paths ?? []);

/**
 * Ordinal (Likert-type) indicators: each standardised indicator cut into `categories` at fixed thresholds.
 * Symmetric: thresholds at the normal quantiles of k/categories, equal shares. Asymmetric: at the quantiles of
 * (k/categories)², so few cases fall in the low categories and many in the high ones. CB-WLSMV estimates them
 * as ordinal (polychoric correlations); the other estimators take the category numbers as continuous.
 */
export interface McOrdinal {
  categories: number;
  thresholds: 'symmetric' | 'asymmetric';
  /** Thresholds as printed by a study (categories − 1 of them, increasing), in place of `thresholds`. */
  cuts?: number[];
  /**
   * The odd-numbered indicators (the 1st, 3rd, …) cut at the mirrored thresholds (negated, in reverse order), so
   * their asymmetry runs the other way (Rhemtulla et al.'s alternating conditions).
   */
  alternate?: boolean;
  /**
   * Indicators cut at their own thresholds (increasing, any number; none: left continuous), in place of the
   * design's: Bandalos (2002) cut half the items to be nearly normal and half to be skewed, and left the outcome's
   * continuous.
   */
  byIndicator?: { indicator: string; cuts: number[] }[];
}

/** The thresholds an ordinal design cuts at, on the standardised scale (the even-numbered indicators' with `alternate`). */
export function ordinalThresholds(o: McOrdinal): number[] {
  if (o.cuts && o.cuts.length === o.categories - 1) return [...o.cuts];
  return Array.from({ length: o.categories - 1 }, (_, i) => {
    const p = (i + 1) / o.categories;
    return qnorm(o.thresholds === 'asymmetric' ? p * p : p);
  });
}

/**
 * The thresholds of indicator j (0-based) named `name`: its own (byIndicator), else the design's, with `alternate`
 * the odd-numbered ones (j even) mirrored.
 */
export function indicatorThresholds(o: McOrdinal, j: number, name?: string): number[] {
  const own = o.byIndicator?.find((x) => x.indicator === name);
  if (own) return [...own.cuts];
  const t = ordinalThresholds(o);
  return o.alternate && j % 2 === 0 ? t.map((x) => -x).reverse() : t;
}

/** The data cut into categories 1 … k at the thresholds (missing values stay missing). */
export function categorise(data: Dataset, o: McOrdinal): Dataset {
  const cols = data.cols.map((c, j) => {
    const t = indicatorThresholds(o, j, data.names[j]);
    // (no thresholds of its own: left continuous)
    if (!t.length) return c;
    return Float64Array.from(c, (v) => (Number.isNaN(v) ? v : 1 + t.filter((x) => v > x).length));
  });
  return { ...data, cols };
}

/**
 * Missing values: a share `rate` of the values, completely at random (MCAR) or depending on an observed
 * variable (MAR: the first indicator stays complete; the higher a case's value on it, the likelier its other
 * values are missing, with probability 2 · rate · rank / n, so `rate` on average), or missing by design: the
 * three-form design (Graham et al., 2006; threeFormBlocks) or the wave-missing design (Graham, Taylor &
 * Cumsille, 2001; waveBlocks), where `rate` is the design's share (threeFormShare, waveShare). Then each
 * estimator's treatment: PLS mean replacement or casewise deletion, CB-SEM casewise deletion or FIML (lavaan only).
 */
export interface McMissing {
  rate: number;
  mechanism: 'MCAR' | 'MAR' | 'three-form' | 'wave-missing';
  /** The wave-missing design: the waves each case misses (default 1). */
  skip?: number;
  pls: 'mean' | 'casewise';
  cb: 'casewise' | 'fiml';
}

/**
 * The three-form design's blocks, per indicator (in the population's order): each construct's indicators go
 * in turn to block X (0, asked on every form), A, B and C (1, 2, 3), so every construct keeps its first
 * indicator complete and spreads the rest over the three forms (Graham et al., 2006).
 */
export function threeFormBlocks(population: McDesign['population']): number[] {
  return population.constructs.flatMap((c) => c.indicators.map((_, k) => k % 4));
}

/** The share of the values the three-form design leaves out: each of A, B and C is missing on a third of the cases. */
export function threeFormShare(blocks: number[]): number {
  return blocks.length ? blocks.filter((b) => b > 0).length / (3 * blocks.length) : 0;
}

/**
 * The wave-missing design's waves, per indicator (in the population's order): each construct is a wave of
 * measurement, in the model's order (0 the first). The first wave is measured on every case; each case misses
 * `skip` of the later waves, all of their indicators, the waves drawn at random among all the sets of `skip`
 * (Graham, Taylor & Cumsille, 2001; Rhemtulla & Hancock, 2016; Feng & Hancock, 2021, for designs chosen after a
 * study has started).
 */
export function waveBlocks(population: McDesign['population']): number[] {
  return population.constructs.flatMap((c, w) => c.indicators.map(() => w));
}

/**
 * The most waves a case can miss: every pair of waves must be measured together on some cases, or their
 * covariance has no data (two later waves stay on each pattern's complement), so W − 3.
 */
export function waveMaxSkip(blocks: number[]): number {
  const waves = blocks.length ? Math.max(...blocks) + 1 : 0;
  return Math.max(0, waves - 3);
}

/** The share of the values the wave-missing design leaves out: each later wave is missing on skip / (W − 1) of the cases. */
export function waveShare(blocks: number[], skip: number): number {
  const waves = blocks.length ? Math.max(...blocks) + 1 : 0;
  if (skip < 1 || skip > waveMaxSkip(blocks)) return 0;
  return (blocks.filter((b) => b > 0).length * skip) / ((waves - 1) * blocks.length);
}

/**
 * A set of `skip` waves drawn at random among the later waves 1 … waves − 1, every set equally likely: the first
 * `skip` of a partial Fisher–Yates shuffle (no list of all the sets, whose number grows combinatorially).
 */
export function drawWaves(waves: number, skip: number, u: () => number): Set<number> {
  const later = Array.from({ length: waves - 1 }, (_, i) => i + 1);
  for (let i = 0; i < skip; i++) {
    const j = i + Math.floor(u() * (later.length - i));
    [later[i], later[j]] = [later[j], later[i]];
  }
  return new Set(later.slice(0, skip));
}

/** The blocks withMissing needs for a design: the three-form blocks or the waves. */
export function missingBlocks(population: McDesign['population'], m: McMissing): number[] {
  return m.mechanism === 'wave-missing' ? waveBlocks(population) : threeFormBlocks(population);
}

/**
 * A replication's data with missing values (NaN) put in as `m` says; `seed` draws which. The planned designs
 * need the blocks of the columns (missingBlocks). Three-form: each case gets one of the three forms at random,
 * and form f leaves out block f. Wave-missing: each case misses a set of `skip` later waves drawn at random
 * (drawWaves).
 */
export function withMissing(data: Dataset, m: McMissing, seed: number, blocks?: number[]): Dataset {
  const u = mulberry32(seed);
  const n = data.cols[0]?.length ?? 0;
  if (m.mechanism === 'wave-missing') {
    if (!blocks || blocks.length !== data.cols.length)
      throw new Error('The wave-missing design needs a wave for every indicator.');
    const skip = m.skip ?? 1;
    if (skip < 1 || skip > waveMaxSkip(blocks))
      throw new Error(
        'Every pair of waves must be measured together on some cases: each case keeps the first wave and at least two later waves.',
      );
    const waves = Math.max(...blocks) + 1;
    const missed = Array.from({ length: n }, () => drawWaves(waves, skip, u));
    const cols = data.cols.map((c, j) =>
      blocks[j] === 0 ? c : Float64Array.from(c, (v, i) => (missed[i].has(blocks[j]) ? NaN : v)),
    );
    return { ...data, cols };
  }
  if (m.mechanism === 'three-form') {
    if (!blocks || blocks.length !== data.cols.length)
      throw new Error('The three-form design needs a block for every indicator.');
    const form = Uint8Array.from({ length: n }, () => 1 + Math.floor(u() * 3));
    const cols = data.cols.map((c, j) =>
      blocks[j] === 0 ? c : Float64Array.from(c, (v, i) => (form[i] === blocks[j] ? NaN : v)),
    );
    return { ...data, cols };
  }
  // MAR: each case's chance follows its rank on the first indicator (0 … n − 1), which stays complete.
  const chance = new Float64Array(n).fill(m.rate);
  if (m.mechanism === 'MAR' && n > 1) {
    const order = Array.from(data.cols[0], (v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
    order.forEach(([, i], rank) => (chance[i] = Math.min(1, (2 * m.rate * (rank + 0.5)) / n)));
  }
  const cols = data.cols.map((c, j) => {
    if (m.mechanism === 'MAR' && j === 0) return c;
    return Float64Array.from(c, (v, i) => (u() < chance[i] ? NaN : v));
  });
  return { ...data, cols };
}

export interface McParam {
  key: string;
  /**
   * 'fit': a test of the CB-SEM model, the χ² test (to 'χ² test') or a fit index against its cutoff (to its
   * label); the rejection rate is the Type I error (value 0: the fitted model is the population's).
   * 'covariance': the correlation of two exogenous constructs.
   * 'reliability': the squared correlation of a construct's composite with the construct (from and to: the
   * construct; value: with ideal weights, the most any weights give; population.ts compositeReliability).
   * 'validity': a measurement check of PLS (mcValidity.ts; rule), from and to its construct(s), 'model' for
   * GoF; value: the population's; the rejection rate is the share failing the rule's cutoff.
   * 'difference': with two groups, a path's value in the second group minus the first's; the rejection rate is
   * the share of samples in which the test finds the groups differ.
   * 'loading': with `loadings`, an indicator's standardised loading on its construct (from: the construct, to: the
   * indicator), CB-SEM only, the estimate alone (no interval or test).
   * 'joint': with a sample-size plan, all its focal hypotheses at once (key 'joint', value 1); the rejection rate is
   * the share of replications in which every focal effect is significant (joint power).
   */
  kind:
    | 'path'
    | 'indirect'
    | 'covariance'
    | 'fit'
    | 'reliability'
    | 'validity'
    | 'difference'
    | 'loading'
    | 'joint';
  from: string;
  to: string;
  /** True standardised value. */
  value: number;
  /** 'reliability': the sum score's (unit weights). */
  unit?: number;
  /** 'validity': the check. */
  rule?: McValidityRule;
  /** A path from a latent interaction term (from: its name): the two constructs whose product it is. */
  interaction?: [string, string];
}

export interface McTask {
  design: McDesign;
  n: number;
  start: number;
  end: number;
}

/** Raw per-replication results for one task; NaN marks a failed replication. */
export interface McPart {
  n: number;
  start: number;
  /** [estimator][param] → per-replication arrays. */
  est: Float64Array[][];
  lo: Float64Array[][];
  hi: Float64Array[][];
  /** CI metric differs from the estimate metric for CB-SEM (unstandardised); truth used for coverage. */
  truthCI: number[][];
  sig: Float64Array[][];
  proper: Float64Array[];
  /** Bootstrap estimators: the rejection (1 / 0, NaN: none) of every test, [estimator][param] per test. */
  tests?: Partial<Record<McTest, Float64Array[][]>>;
  /**
   * Bootstrap estimators: each replication's bootstrap SE (two groups: the pooled SE of the difference), NaN where
   * there are no draws; absent from an older helper's answer.
   */
  se?: Float64Array[][];
  /**
   * Bootstrap estimators: each replication's admissible bootstrap draws, [estimator] per replication (two groups:
   * the group with fewer), NaN without a bootstrap; absent from an older helper's answer.
   */
  kept?: Float64Array[];
}

/**
 * The parameters of a design: fit tests with a CB-SEM estimator, composite reliabilities with a PLS or regression
 * one; with two groups, the difference of each estimated path only.
 */
export const designParameters = (design: McDesign, pop: Population): McParam[] =>
  design.groups
    ? groupDifferences(pop, buildPopulation(groupPopulation(design)))
    : mcParameters(
        pop,
        design.estimators.some((e) => e.method === 'cb'),
        design.estimators.some((e) => e.method !== 'cb'),
        design.estimators.some((e) => e.method === 'pls'),
        design.bootSamples > 0,
        hasCbChecks(design),
        design.loadings === true && design.estimators.some((e) => e.method === 'cb'),
        design.rmseaTests === true,
      );

/** Each estimated path's difference between the groups (second minus first). */
function groupDifferences(first: Population, second: Population): McParam[] {
  const C = first.constructs;
  const out: McParam[] = [];
  C.forEach((f, i) =>
    C.forEach((t, j) => {
      if (first.specified[i][j])
        out.push({
          key: `diff:${f}:${t}`,
          kind: 'difference',
          from: f,
          to: t,
          value: second.paths[i][j] - first.paths[i][j],
        });
    }),
  );
  return out;
}

/** Whether the design's CB-SEM estimators report the measurement checks. */
export const hasCbChecks = (design: McDesign) =>
  design.cbChecks === true && design.estimators.some((e) => e.method === 'cb');

export function mcParameters(
  pop: Population,
  withFit = false,
  withReliability = false,
  withValidity = false,
  bootstrap = false,
  cbChecks = false,
  withLoadings = false,
  rmseaTests = false,
): McParam[] {
  const C = pop.constructs;
  const out: McParam[] = [];
  if (withFit) {
    // 1: the estimated model is not the population's, so a rejection is power, not a Type I error.
    const value = pop.misspecified ? 1 : 0;
    out.push({ key: 'fit:chisq', kind: 'fit', from: 'model', to: 'χ² test', value });
    for (const f of [...MC_FIT_INDICES, ...(rmseaTests ? MC_RMSEA_TESTS : [])])
      out.push({ key: `fit:${f.id}`, kind: 'fit', from: 'model', to: f.label, value });
  }
  C.forEach((f, i) =>
    C.forEach((t, j) => {
      if (pop.specified[i][j])
        out.push({ key: `path:${f}:${t}`, kind: 'path', from: f, to: t, value: pop.paths[i][j] });
    }),
  );
  // (the estimators standardise the interaction term: its true value is the standardised coefficient)
  for (const x of pop.interactions) {
    const from = interactionTerm({ a: C[x.a], b: C[x.b] });
    out.push({
      key: `path:${from}:${C[x.to]}`,
      kind: 'path',
      from,
      to: C[x.to],
      value: x.standardised,
      interaction: [C[x.a], C[x.b]],
    });
  }
  for (const k of pop.covariances)
    out.push({
      key: `cov:${C[k.a]}:${C[k.b]}`,
      kind: 'covariance',
      from: C[k.a],
      to: C[k.b],
      value: k.value,
    });
  C.forEach((f, i) =>
    C.forEach((t, j) => {
      if (Math.abs(pop.indirect[i][j]) > 1e-12)
        out.push({
          key: `indirect:${f}:${t}`,
          kind: 'indirect',
          from: f,
          to: t,
          value: pop.indirect[i][j],
        });
    }),
  );
  if (withLoadings)
    C.forEach((name, j) => {
      if (!pop.factor[j]) return;
      for (const i of pop.blocks[j])
        out.push({
          key: `loading:${name}:${pop.names[i]}`,
          kind: 'loading',
          from: name,
          to: pop.names[i],
          value: pop.loadings[i],
        });
    });
  if (withReliability)
    C.forEach((name, j) => {
      if (pop.blocks[j].length < 2) return;
      out.push({
        key: `reliability:${name}`,
        kind: 'reliability',
        from: name,
        to: name,
        value: idealReliability(pop, j),
        unit: unitReliability(pop, j),
      });
    });
  if (withValidity || cbChecks)
    for (const [key, value] of validityValues(populationValidityInputs(pop))) {
      const [rule, a, b] = key.split(':') as [McValidityRule, string?, string?];
      // (a construct in the population only is not estimated)
      if ([a, b].some((x) => x !== undefined && pop.omitted[C.indexOf(x)])) continue;
      // (HTMT inference needs the bootstrap)
      if (rule === 'htmtci' && !bootstrap) continue;
      if (CB_ONLY_RULES.includes(rule) && !cbChecks) continue;
      if (PLS_ONLY_RULES.includes(rule) && !withValidity) continue;
      out.push({
        key: `validity:${key}`,
        kind: 'validity',
        from: a ?? 'model',
        to: b ?? a ?? 'model',
        value,
        rule,
      });
    }
  return out;
}

/**
 * The factor from the standardised metric to the metric of the confidence intervals, per estimator and parameter.
 * CB-SEM CIs are for unstandardised effects in the marker metric: β · λ_mk(to) / λ_mk(from); a covariance
 * ρ · λ_mk(a) · λ_mk(b). PLS CIs are standardised (1).
 */
export function ciScale(design: McDesign, pop: Population, params: McParam[]): number[][] {
  const ci = (name: string) => pop.constructs.indexOf(name);
  return estimatorRuns(design).map((e) => {
    // (on parcels: the marker is the first parcel, the mean of its items, loading their mean loading)
    const marker = (name: string) => {
      const first = e.parcels?.find((x) => x.construct === name)?.groups[0];
      if (!first) return pop.markerLoading[ci(name)];
      return first.reduce((s, item) => s + pop.loadings[pop.names.indexOf(item)], 0) / first.length;
    };
    return params.map((p) => {
      if (p.kind === 'fit' || p.kind === 'loading') return NaN;
      if (e.method !== 'cb' || p.kind === 'reliability' || p.kind === 'validity') return 1;
      const fromLoading = marker(p.from);
      const toLoading = marker(p.to);
      if (p.kind === 'covariance') return fromLoading * toLoading;
      return toLoading / fromLoading;
    });
  });
}

/** The true values the confidence intervals are checked against, per estimator and parameter (see ciScale). */
export function ciTruth(design: McDesign, pop: Population, params: McParam[]): number[][] {
  const scale = ciScale(design, pop, params);
  return scale.map((perParam) => perParam.map((f, pi) => params[pi].value * f));
}

/** Indirect effects (total − direct) of a path matrix [from][to]. */
function indirectOf(B: number[][]): number[][] {
  const J = B.length;
  const total = B.map((r) => r.slice());
  let power = B.map((r) => r.slice());
  for (let step = 1; step < J; step++) {
    const next = power.map((r) => r.map(() => 0));
    for (let i = 0; i < J; i++)
      for (let k = 0; k < J; k++)
        if (power[i][k]) for (let j = 0; j < J; j++) next[i][j] += power[i][k] * B[k][j];
    power = next;
    for (let i = 0; i < J; i++) for (let j = 0; j < J; j++) total[i][j] += power[i][j];
  }
  return total.map((r, i) => r.map((v, j) => v - B[i][j]));
}

/** The PLS model with every construct in one outer mode (undefined: as specified). */
function withMode(spec: ModelSpec, mode: Mode | undefined): ModelSpec {
  if (!mode) return spec;
  return { ...spec, constructs: spec.constructs.map((c) => ({ ...c, mode })) };
}

/**
 * A fit index of a CB-SEM fit: the robust one where the estimator has it (MLM, MLMV, MLR). The RMSEA interval's
 * bounds have no robust version here: NaN for a robust estimator (the R engine has lavaan's).
 */
function fitIndex(fit: CbFit, rule: McFitRule): number {
  const id = fitMeasureOf(rule);
  if (id === 'cfi') return fit.cfiRobust ?? fit.cfi;
  if (id === 'tli') return fit.tliRobust ?? fit.tli;
  if (id === 'rmsea') return fit.rmseaRobust ?? fit.rmsea;
  if (id === 'rmsea.ci.lower') return fit.rmseaRobust === undefined ? fit.rmseaLow : NaN;
  if (id === 'rmsea.ci.upper') return fit.rmseaRobust === undefined ? fit.rmseaHigh : NaN;
  return fit.srmr;
}

/**
 * CB-SEM's measurement checks of one replication: ρc, AVE and Fornell–Larcker from the standardised loadings
 * and factor correlations, HTMT from the complete cases' indicator correlations, and per pair of exogenous
 * factors the upper bound of the factor correlation's 1 − α delta-method interval (from the covariance and the
 * two variances: r = c / √(v_a v_b)). χ²(1) needs a refit with the correlation fixed at 1: R engine only (NaN).
 */
function cbValidity(
  cb: ReturnType<typeof estimateCb>,
  data: Dataset,
  pop: Population,
  alpha: number,
  bootSamples: number,
  seed: number,
): Map<string, number> {
  const names = cb.indicators.map((x) => x.name);
  const raw = names.map((nm) => data.cols[data.names.indexOf(nm)]);
  const rows = raw[0].length;
  const keep = Array.from({ length: rows }, (_, i) => i).filter((i) =>
    raw.every((c) => Number.isFinite(c[i])),
  );
  const X = raw.map((c) => standardize(Float64Array.from(keep, (i) => c[i])));
  const blocks = cb.constructs.map((_, j) =>
    cb.indicators.flatMap((x, i) => (x.construct === j ? [i] : [])),
  );
  const find = (a: string, b: string) =>
    cb.estimates.find(
      (x) => x.op === '~~' && ((x.lhs === a && x.rhs === b) || (x.lhs === b && x.rhs === a)),
    );
  const K = cb.constructs.length;
  // (an endogenous factor's ~~ is its residual variance: the interval needs two exogenous factors)
  const endogenous = new Set(cb.estimates.filter((x) => x.op === '~').map((x) => x.lhs));
  const upper = Array.from({ length: K }, () => new Array<number>(K).fill(NaN));
  cb.constructs.forEach((a, i) =>
    cb.constructs.forEach((b, j) => {
      if (j <= i || !cb.vcov) return;
      const c = find(a, b),
        va = find(a, a),
        vb = find(b, b);
      if (!c || c.index === undefined || !va || !vb) return;
      if (endogenous.has(a) || endogenous.has(b)) return;
      const r = c.est / Math.sqrt(va.est * vb.est);
      // gradient of r in (c, v_a, v_b); a fixed variance contributes nothing
      const g: [number | undefined, number][] = [
        [c.index, r / c.est],
        [va.index, -r / (2 * va.est)],
        [vb.index, -r / (2 * vb.est)],
      ];
      let v = 0;
      for (const [p, gp] of g)
        for (const [q, gq] of g)
          if (p !== undefined && q !== undefined) v += gp * gq * cb.vcov![p][q];
      upper[i][j] = upper[j][i] = r + qnorm(1 - alpha / 2) * Math.sqrt(v);
    }),
  );
  return validityValues({
    constructs: cb.constructs,
    blocks,
    factor: cb.constructs.map((name) => pop.factor[pop.constructs.indexOf(name)] ?? false),
    loadings: cb.stdLoadings,
    C: cb.lvCor,
    R: X.map((a) => X.map((b) => corStd(a, b))),
    r2: cb.r2Constructs,
    ...(bootSamples > 0 ? { boot: { cols: X, samples: bootSamples, seed } } : {}),
    factorTests: { upper, chi1: upper.map((row) => row.map(() => NaN)) },
  });
}

export const replicationSeed = (seed: number, n: number, r: number) =>
  sampleSeed(seed, ((n * 100003) ^ r) >>> 0);

export function runMcTask(
  task: McTask,
  onProgress?: (done: number, total: number) => void,
): McPart {
  const { design, n } = task;
  const pop = buildPopulation(design.population);
  // (the card asks for the R engine first; simulation.tsx blocked)
  if (pop.interactions.length)
    throw new Error('Latent interactions are estimated by the R engine (cSEM product indicators).');
  if (design.groups) throw new Error('Two groups are compared by the R engine.');
  if (design.parcelings?.length) throw new Error('Parcels are estimated by the R engine (lavaan).');
  if (
    design.population.crossLoadings?.some((x) => x.estimated) &&
    design.estimators.some((e) => e.method === 'cb')
  )
    throw new Error('Estimated cross-loadings are fitted by lavaan (R engine).');
  const params = designParameters(design, pop);
  const E = design.estimators.length,
    count = Math.max(0, task.end - task.start);
  const arr = () =>
    Array.from({ length: E }, () => params.map(() => new Float64Array(count).fill(NaN)));
  const est = arr(),
    lo = arr(),
    hi = arr(),
    sig = arr(),
    se = arr();
  // (admissible bootstrap draws per estimator and replication; NaN without a bootstrap)
  const kept = Array.from({ length: E }, () => new Float64Array(count).fill(NaN));
  const proper = Array.from({ length: E }, () => new Float64Array(count).fill(NaN));
  const tests = Object.fromEntries(MC_TESTS.map((t) => [t, arr()])) as Record<
    McTest,
    Float64Array[][]
  >;
  const inference = design.inference ?? DEFAULT_INFERENCE;
  const blocks = design.population.constructs.map((c) => ({
    construct: c.name,
    indicators: c.indicators,
  }));
  const C = pop.constructs;
  const ci = (name: string) => C.indexOf(name);
  const truthCI = ciTruth(design, pop, params);
  const zc = zCrit(design.alpha);
  const plsSpec = specFromPopulation(design.population, design.factorModel ? 'factor' : undefined);
  const cbSpec = specFromPopulation(design.population, 'factor');

  for (let k = 0; k < count; k++) {
    const r = task.start + k;
    const continuous = generateData(pop, n, replicationSeed(design.seed, n, r));
    const complete = design.ordinal ? categorise(continuous, design.ordinal) : continuous;
    const miss = design.missing && design.missing.rate > 0 ? design.missing : null;
    const data = miss
      ? withMissing(
          complete,
          miss,
          replicationSeed(design.seed + 3, n, r),
          missingBlocks(design.population, miss),
        )
      : complete;
    design.estimators.forEach((e, ei) => {
      try {
        if (e.method === 'pls') {
          // (the card asks for the R engine first; simulation.tsx blocked)
          if (e.approach === 'GSCA') throw new Error('GSCA is estimated by cSEM (R engine).');
          const opts = {
            ...DEFAULT_OPTIONS,
            consistent: e.consistent,
            scheme: e.scheme ?? 'path',
            missing: miss?.pls ?? DEFAULT_OPTIONS.missing,
          };
          const spec = withMode(plsSpec, e.mode);
          const prep = preparePls(data, spec, opts);
          const { m, st, core, X } = prep.estimate(prep.cols);
          if (!core.converged) throw new Error('not converged');
          const validity = params.some((p) => p.kind === 'validity')
            ? validityValues({
                constructs: m.constructs,
                blocks: m.blocks,
                factor: m.constructs.map(
                  (name) => pop.factor[pop.constructs.indexOf(name)] ?? false,
                ),
                loadings: st.loadings,
                C: st.C,
                R: X.map((a) => X.map((b) => corStd(a, b))),
                r2: st.rSquared,
                cross: X.map((x) => core.scores.map((y) => corStd(x, y))),
                ...(design.bootSamples > 0
                  ? {
                      boot: {
                        cols: X,
                        samples: design.bootSamples,
                        seed: replicationSeed(design.seed + 5, n, r),
                      },
                    }
                  : {}),
              })
            : null;
          params.forEach((p, pi) => {
            if (p.kind === 'fit' || p.kind === 'loading') return;
            const i = ci(p.from),
              j = ci(p.to);
            if (p.kind === 'validity') {
              const v = validity?.get(p.key.slice('validity:'.length)) ?? NaN;
              est[ei][pi][k] = v;
              sig[ei][pi][k] = failsCutoff(p.rule!, v);
              return;
            }
            if (p.kind === 'reliability') {
              // (the estimated weights of the construct's indicators, in the population's order)
              const w = pop.blocks[i].map((x) => core.w[m.indicatorNames.indexOf(pop.names[x])]);
              est[ei][pi][k] = compositeReliability(pop, i, w);
              return;
            }
            let value: number;
            if (p.kind === 'path') value = st.pathCoef[i][j];
            else if (p.kind === 'covariance') value = st.C[i][j];
            else value = st.totalEffects[i][j] - st.pathCoef[i][j]; // (the indirect effect)
            est[ei][pi][k] = value;
          });
          if (design.bootSamples > 0) {
            const part = runRange({
              job: 'pls',
              data,
              spec,
              options: opts,
              seed: replicationSeed(design.seed + 1, n, r),
              start: 0,
              end: design.bootSamples,
              jackknife: inference.interval === 'bca',
              keepInadmissible: inference.inadmissible === 'keep',
            });
            const keys = part.params.map((x) => x.key);
            const flips =
              inference.signChange === 'construct'
                ? constructFlips(blocks, keys, part.originals, part.draws)
                : null;
            const cases = prep.cols[0].length;
            // (a draw that failed or was inadmissible is NaN in every parameter)
            kept[ei][k] = part.draws.length ? part.draws[0].filter(Number.isFinite).length : 0;
            params.forEach((p, pi) => {
              const bi = keys.indexOf(p.key);
              if (p.kind === 'fit' || bi < 0) return;
              // (draws that failed are NaN in every parameter: dropped)
              const v = correctedDraws(
                part.draws[bi],
                part.originals[bi],
                inference.signChange,
                flips ? { from: flips.get(p.from)!, to: flips.get(p.to)! } : undefined,
              );
              const res = bootTests(
                v,
                part.originals[bi],
                design.alpha,
                cases,
                part.jack ? Array.from(part.jack[bi]) : undefined,
              );
              [lo[ei][pi][k], hi[ei][pi][k]] = res.ci[inference.interval];
              sig[ei][pi][k] = res.reject[inference.interval];
              se[ei][pi][k] = sampleSdOf(v.filter(Number.isFinite));
              for (const t of MC_TESTS) tests[t][ei][pi][k] = res.reject[t];
            });
          }
          // PLSc: the rule the bootstrap drops draws by (cSEM's verify(): ρA in (0, 1], loadings within ±1,
          // positive semi-definite construct and model-implied indicator correlations).
          // PLS composites are always admissible.
          const R = hasNonlinearTerms(spec) ? undefined : X.map((a) => X.map((b) => corStd(a, b)));
          proper[ei][k] = e.consistent && plscProblems(m, st, R).problems.length ? 0 : 1;
        } else if (e.method === 'regression') {
          const fit = regressionFit(data, plsSpec, miss?.pls ?? 'mean', e.dr);
          const indirect = indirectOf(fit.paths);
          params.forEach((p, pi) => {
            if (p.kind === 'fit' || p.kind === 'loading') return;
            const i = fit.constructs.indexOf(p.from),
              j = fit.constructs.indexOf(p.to);
            if (p.kind === 'validity') return;
            if (p.kind === 'reliability') {
              est[ei][pi][k] = unitReliability(pop, i);
            } else if (p.kind === 'covariance') {
              est[ei][pi][k] = fit.C[i][j];
            } else if (p.kind === 'indirect') {
              est[ei][pi][k] = indirect[i][j];
            } else {
              const b = fit.paths[i][j],
                s = fit.se[i][j],
                df = fit.df[j];
              const crit = tCrit(design.alpha, df);
              est[ei][pi][k] = b;
              lo[ei][pi][k] = b - crit * s;
              hi[ei][pi][k] = b + crit * s;
              sig[ei][pi][k] = tTestP(b / s, df) < design.alpha ? 1 : 0;
            }
          });
          proper[ei][k] = fit.admissible ? 1 : 0;
        } else {
          const cb = estimateCb(data, cbSpec, miss?.cb ?? 'casewise', e.estimator);
          if (!cb.converged) throw new Error('not converged');
          const mc =
            params.some((p) => p.kind === 'indirect') && design.mcDraws > 0
              ? mcIndirect(
                  cb,
                  design.mcDraws,
                  replicationSeed(design.seed + 2, n, r),
                  1 - design.alpha,
                )
              : [];
          const validity =
            hasCbChecks(design) && params.some((p) => p.kind === 'validity')
              ? cbValidity(
                  cb,
                  data,
                  pop,
                  design.alpha,
                  design.bootSamples,
                  replicationSeed(design.seed + 5, n, r),
                )
              : null;
          params.forEach((p, pi) => {
            if (p.kind === 'validity') {
              const v = validity?.get(p.key.slice('validity:'.length)) ?? NaN;
              est[ei][pi][k] = v;
              sig[ei][pi][k] = failsCutoff(p.rule!, v);
              return;
            }
            // (CB-SEM estimates no composites)
            if (p.kind === 'reliability') return;
            if (p.kind === 'fit') {
              const index = fitRuleOf(p.key);
              if (index) {
                const v = fitIndex(cb.fit, index);
                est[ei][pi][k] = v;
                if (Number.isFinite(v)) sig[ei][pi][k] = poorFit(index, v) ? 1 : 0;
                return;
              }
              // Scaled statistic for robust estimators; ULS has no χ² p-value.
              const pv = cb.fit.pvalueScaled ?? cb.fit.pvalue;
              est[ei][pi][k] = cb.fit.chisqScaled ?? cb.fit.chisq;
              if (Number.isFinite(pv)) sig[ei][pi][k] = pv < design.alpha ? 1 : 0;
              return;
            }
            if (p.kind === 'loading') {
              const e2 = cb.estimates.find(
                (x) => x.op === '=~' && x.lhs === p.from && x.rhs === p.to,
              );
              if (e2) est[ei][pi][k] = e2.std;
              return;
            }
            const i = cb.constructs.indexOf(p.from),
              j = cb.constructs.indexOf(p.to);
            if (p.kind === 'covariance') {
              const e2 = cb.estimates.find(
                (x) =>
                  x.op === '~~' &&
                  ((x.lhs === p.from && x.rhs === p.to) || (x.lhs === p.to && x.rhs === p.from)),
              );
              if (!e2) return;
              est[ei][pi][k] = e2.std;
              if (e2.se) {
                lo[ei][pi][k] = e2.est - zc * e2.se;
                hi[ei][pi][k] = e2.est + zc * e2.se;
                sig[ei][pi][k] = (e2.p ?? 1) < design.alpha ? 1 : 0;
              }
            } else if (p.kind === 'path') {
              est[ei][pi][k] = cb.stdPaths[i][j];
              const e2 = cb.estimates.find(
                (x) => x.op === '~' && x.lhs === p.to && x.rhs === p.from,
              );
              if (e2?.se) {
                lo[ei][pi][k] = e2.est - zc * e2.se;
                hi[ei][pi][k] = e2.est + zc * e2.se;
                sig[ei][pi][k] = (e2.p ?? 1) < design.alpha ? 1 : 0;
              }
            } else {
              est[ei][pi][k] = cb.stdIndirect[i][j];
              const m = mc.find((x) => x.from === p.from && x.to === p.to);
              if (m) {
                lo[ei][pi][k] = m.ciLow;
                hi[ei][pi][k] = m.ciHigh;
                sig[ei][pi][k] = m.ciLow > 0 || m.ciHigh < 0 ? 1 : 0;
              }
            }
          });
          proper[ei][k] = cb.warnings.some((w) => w.includes('Heywood')) ? 0 : 1;
        }
      } catch {
        // replication failed for this estimator: leave NaN
      }
    });
    onProgress?.(k + 1, count);
  }
  return { n, start: task.start, est, lo, hi, truthCI, sig, proper, tests, se, kept };
}

export interface McSummaryRow {
  estimator: string;
  n: number;
  param: McParam;
  reps: number;
  failed: number;
  improper: number;
  mean: number;
  bias: number;
  relBias: number | null;
  sd: number;
  rmse: number;
  coverage: number | null;
  /** Mean confidence interval width, standardised (CB-SEM: the marker-metric width divided by ciScale). */
  width: number | null;
  /** Rejection rate: power if the true value ≠ 0, else Type I error. */
  rejection: number | null;
  /** The distribution of the estimates (one range per parameter, shared by all estimators and sample sizes). */
  hist?: McHistogram;
  /** Bootstrap estimators: the rejection rate of every test computed. */
  tests?: Partial<Record<McTest, number>>;
  /**
   * Bootstrap estimators: the mean bootstrap SE over the Monte Carlo SD of the estimates (1: the bootstrap gets
   * the sampling variability right; above 1, as PLS at small n, its tests are conservative).
   */
  seRatio?: number;
  /**
   * Bootstrap estimators: the share of replications whose bootstrap kept fewer than THIN_BOOT admissible draws
   * (or fewer than all, below THIN_BOOT samples), and the median count kept: intervals from so few draws mean little.
   */
  thinBoot?: number;
  keptMedian?: number;
}

/** Fewer admissible bootstrap draws than this flag a replication's bootstrap as thin. */
export const THIN_BOOT = 100;

/** The share of thin bootstraps among the replications' counts of admissible draws, and the median count. */
export function thinBootstrap(kept: number[], bootSamples: number) {
  const limit = Math.min(THIN_BOOT, bootSamples);
  const thin = kept.filter((c) => c < limit).length;
  const sorted = [...kept].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  const keptMedian =
    sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { thinBoot: thin / kept.length, keptMedian };
}

/** Counts of estimates in HIST_BINS equal bins over [lo, hi]; estimates outside the range counted apart. */
export interface McHistogram {
  lo: number;
  hi: number;
  counts: number[];
  below: number;
  above: number;
  /**
   * Kernel density of the estimates at DENSITY_POINTS evenly spaced points from densityLo to densityHi (Gaussian kernel,
   * R's default bandwidth bw.nrd0, as density() and ggplot2's geom_density draw it); absent in results saved
   * before it was added.
   */
  density?: number[];
  /**
   * The density's range: the histogram's widened by three of the widest bandwidth among the estimators, as
   * R's density() reaches past the data (cut = 3), so the curves come down to 0; absent before it was added
   * (the density then spans lo to hi).
   */
  densityLo?: number;
  densityHi?: number;
}

const HIST_BINS = 40;
export const DENSITY_POINTS = 101;

/** Gaussian kernel density of the values (R's bandwidth bw.nrd0) at DENSITY_POINTS points from lo to hi. */
export function kernelDensity(values: number[], lo: number, hi: number): number[] {
  return densityAt(values, bandwidthNrd0(values), lo, hi, DENSITY_POINTS).map((p) => p.y);
}

/**
 * The histogram range of each parameter: the 0.5th to 99.5th percentile of all its estimates (every
 * estimator and sample size), widened to include the true value. Extreme estimates (an inadmissible PLSc
 * solution) would otherwise squeeze the rest into a few bins.
 */
function histRanges(
  params: McParam[],
  parts: McPart[],
): { lo: number; hi: number; densityLo: number; densityHi: number }[] {
  return params.map((param, pi) => {
    const all: number[] = [];
    // (each estimator's estimates at each sample size, for its bandwidth)
    const series = new Map<string, number[]>();
    for (const part of parts)
      part.est.forEach((perParam, ei) => {
        const key = `${ei}:${part.n}`;
        const own = series.get(key) ?? [];
        for (const v of perParam[pi])
          if (Number.isFinite(v)) {
            all.push(v);
            own.push(v);
          }
        series.set(key, own);
      });
    if (!all.length) return { lo: NaN, hi: NaN, densityLo: NaN, densityHi: NaN };
    all.sort((a, b) => a - b);
    const at = (q: number) => all[Math.min(all.length - 1, Math.floor(q * all.length))];
    let lo = Math.min(at(0.005), param.kind === 'fit' ? Infinity : param.value);
    let hi = Math.max(at(0.995), param.kind === 'fit' ? -Infinity : param.value);
    if (hi - lo < 1e-9) {
      lo -= 0.05;
      hi += 0.05;
    }
    let bw = 0;
    for (const values of series.values())
      if (values.length > 1) bw = Math.max(bw, bandwidthNrd0(values) || 0);
    return { lo, hi, densityLo: lo - 3 * bw, densityHi: hi + 3 * bw };
  });
}

function histogram(
  values: number[],
  range: { lo: number; hi: number; densityLo: number; densityHi: number },
): McHistogram | undefined {
  if (!Number.isFinite(range.lo)) return undefined;
  const counts = new Array<number>(HIST_BINS).fill(0);
  let below = 0;
  let above = 0;
  const width = (range.hi - range.lo) / HIST_BINS;
  for (const v of values) {
    if (v < range.lo) below++;
    else if (v > range.hi) above++;
    else counts[Math.min(HIST_BINS - 1, Math.floor((v - range.lo) / width))]++;
  }
  if (values.length < 2) return { lo: range.lo, hi: range.hi, counts, below, above };
  return {
    lo: range.lo,
    hi: range.hi,
    counts,
    below,
    above,
    density: kernelDensity(values, range.densityLo, range.densityHi),
    densityLo: range.densityLo,
    densityHi: range.densityHi,
  };
}

export function summariseMc(design: McDesign, parts: McPart[]): McSummaryRow[] {
  const pop = buildPopulation(design.population);
  const params = designParameters(design, pop);
  const scale = ciScale(design, pop, params);
  const ranges = histRanges(params, parts);
  const rows: McSummaryRow[] = [];
  for (const n of design.sampleSizes) {
    const ps = parts.filter((p) => p.n === n).sort((a, b) => a.start - b.start);
    if (ps.length === 0) continue;
    estimatorRuns(design).forEach((e, ei) => {
      params.forEach((param, pi) => {
        const ests: number[] = [],
          cover: number[] = [],
          widths: number[] = [],
          rej: number[] = [],
          ses: number[] = [];
        const byTest = new Map<McTest, number[]>();
        let failed = 0,
          improper = 0;
        const keptCounts: number[] = [];
        for (const part of ps) {
          const len = part.est[ei][pi].length;
          for (let k = 0; k < len; k++) {
            const v = part.est[ei][pi][k];
            if (!Number.isFinite(v)) {
              failed++;
              continue;
            }
            if (part.proper[ei][k] === 0) {
              improper++;
              // (as Rhemtulla et al. 2012 and Flora & Curran 2004: improper solutions left out of every summary)
              if (design.excludeImproper) continue;
            }
            ests.push(v);
            const kc = part.kept?.[ei]?.[k];
            if (kc !== undefined && Number.isFinite(kc)) keptCounts.push(kc);
            const l = part.lo[ei][pi][k],
              h = part.hi[ei][pi][k];
            const truth = part.truthCI[ei][pi];
            if (Number.isFinite(l) && Number.isFinite(h)) {
              cover.push(l <= truth && truth <= h ? 1 : 0);
              widths.push((h - l) / Math.abs(scale[ei][pi]));
            }
            const sg = part.sig[ei][pi][k];
            if (Number.isFinite(sg)) rej.push(sg);
            const bse = part.se?.[ei]?.[pi]?.[k];
            if (bse !== undefined && Number.isFinite(bse)) ses.push(bse);
            for (const t of MC_TESTS) {
              const x = part.tests?.[t]?.[ei]?.[pi]?.[k];
              if (x === undefined || !Number.isFinite(x)) continue;
              if (!byTest.has(t)) byTest.set(t, []);
              byTest.get(t)!.push(x);
            }
          }
        }
        const R = ests.length;
        if ((param.kind === 'fit' || param.kind === 'loading') && e.method !== 'cb') return;
        if (param.kind === 'reliability' && e.method === 'cb') return;
        if (param.kind === 'validity') {
          const rule = param.rule!;
          if (e.method === 'regression') return;
          if (e.method === 'pls' && CB_ONLY_RULES.includes(rule)) return;
          if (e.method === 'cb' && (!hasCbChecks(design) || PLS_ONLY_RULES.includes(rule))) return;
        }
        const mean = R ? ests.reduce((s, x) => s + x, 0) / R : NaN;
        const sd = R > 1 ? Math.sqrt(ests.reduce((s, x) => s + (x - mean) ** 2, 0) / (R - 1)) : NaN;
        let rmse = NaN;
        if (param.kind !== 'fit' && R)
          rmse = Math.sqrt(ests.reduce((s, x) => s + (x - param.value) ** 2, 0) / R);
        rows.push({
          estimator: e.id,
          n,
          param,
          reps: R,
          failed,
          improper,
          mean,
          // For the χ² test row, `mean` is the mean statistic; bias is not meaningful.
          bias: param.kind === 'fit' ? NaN : mean - param.value,
          relBias:
            param.kind !== 'fit' && Math.abs(param.value) > 1e-12
              ? (mean - param.value) / param.value
              : null,
          sd,
          rmse,
          coverage: cover.length ? cover.reduce((s, x) => s + x, 0) / cover.length : null,
          width: widths.length ? widths.reduce((s, x) => s + x, 0) / widths.length : null,
          rejection: rej.length ? rej.reduce((s, x) => s + x, 0) / rej.length : null,
          hist: histogram(ests, ranges[pi]),
          ...(ses.length > 1 && sd > 0
            ? { seRatio: ses.reduce((a, b) => a + b, 0) / ses.length / sd }
            : {}),
          ...(keptCounts.length ? thinBootstrap(keptCounts, design.bootSamples) : {}),
          ...(byTest.size
            ? {
                tests: Object.fromEntries(
                  [...byTest].map(([t, xs]) => [t, xs.reduce((a, b) => a + b, 0) / xs.length]),
                ),
              }
            : {}),
        });
      });
      const joint = jointRow(design, params, ps, ei);
      if (joint) rows.push({ ...joint, estimator: e.id, n });
    });
  }
  return rows;
}

/** The joint-power parameter of a plan's focal hypotheses. */
export const JOINT_PARAM: McParam = {
  key: 'joint',
  kind: 'joint',
  from: 'all focal hypotheses',
  to: '',
  value: 1,
};

/**
 * Joint power of a plan's focal hypotheses for one estimator at one sample size: the share of replications in
 * which every focal effect is significant with the population's sign (replications where any focal test is missing are left out, as each
 * parameter's rejection rate leaves them out). Null without a plan or focal parameters.
 */
function jointRow(
  design: McDesign,
  params: McParam[],
  parts: McPart[],
  ei: number,
): Omit<McSummaryRow, 'estimator' | 'n'> | null {
  const focal = (design.plan?.focal ?? [])
    .map((k) => params.findIndex((p) => p.key === k))
    .filter((i) => i >= 0);
  if (!focal.length) return null;
  let all = 0,
    counted = 0,
    total = 0;
  for (const part of parts) {
    const len = part.est[ei][focal[0]].length;
    for (let k = 0; k < len; k++) {
      total++;
      let ok = true,
        missing = false;
      for (const pi of focal) {
        const sg = part.sig[ei][pi][k];
        if (!Number.isFinite(sg)) missing = true;
        // (significant in the hypothesised direction: a wrong-signed rejection does not support it)
        else if (sg !== 1 || part.est[ei][pi][k] * params[pi].value <= 0) ok = false;
      }
      if (missing) continue;
      counted++;
      if (ok) all++;
    }
  }
  return {
    param: JOINT_PARAM,
    reps: counted,
    failed: total - counted,
    improper: 0,
    mean: NaN,
    bias: NaN,
    relBias: null,
    sd: NaN,
    rmse: NaN,
    coverage: null,
    width: null,
    rejection: counted ? all / counted : null,
  };
}

/** Tasks: every sample size split into `chunks` replication ranges. */
export function mcTasks(design: McDesign, chunks: number): McTask[] {
  const out: McTask[] = [];
  for (const n of design.sampleSizes) {
    const k = Math.max(1, Math.min(chunks, design.replications));
    for (let i = 0; i < k; i++) {
      const start = Math.floor((i * design.replications) / k),
        end = Math.floor(((i + 1) * design.replications) / k);
      if (end > start) out.push({ design, n, start, end });
    }
  }
  return out;
}
