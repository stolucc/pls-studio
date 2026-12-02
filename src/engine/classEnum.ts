// Class enumeration Monte Carlo (Nylund, Asparouhov & Muthén 2007; Bauer & Curran 2003): the design of a mixture
// population (latent classes, growth mixture or factor mixture), and the summary of what each criterion picks over
// the replications. The replications themselves run in R (rengine/R/mixmc.R: the fits, the Vuong-Lo-Mendell-Rubin
// test and the bootstrap likelihood ratio test).

import { clampNum, isObj, oneOf } from '../parse';

export type ClassEnumModel = 'lca' | 'growth' | 'factor';
export type ClassEnumScale = 'binary' | 'continuous';
export type Across = 'invariant' | 'varying';

/** A growth mixture class: growth factor means (intercept, slope), their variances and covariance, residual variances. */
export interface GrowthClass {
  alpha: [number, number];
  /** Var(intercept), Cov(intercept, slope), Var(slope). */
  psi: [number, number, number];
  theta: number[];
}

export interface ClassEnumDesign {
  model: ClassEnumModel;
  /** Latent class models: binary or continuous items. */
  scale: ClassEnumScale;
  /** The classes' shares of the population (they sum to 1). */
  shares: number[];
  /**
   * Item by class: the probability of a 1 (binary latent class and factor mixture models; for the factor mixture,
   * at a factor score of 0) or the mean (continuous items).
   */
  items: number[][];
  /** Continuous items: each item's variance, the same in every class. */
  variances: number[];
  /** Factor mixture: each item's loading and the factor variance (logit metric, the same in every class). */
  loadings: number[];
  factorVariance: number;
  /** Growth mixture: the time scores, each class's growth parameters, and the repeated measures' skew and kurtosis. */
  times: number[];
  growth: GrowthClass[];
  skew: number;
  kurtosis: number;
  /** Growth mixture models fitted: which variance parameters are the same in every class. */
  psiVar: Across;
  psiCov: Across;
  thetaAcross: Across;
  /**
   * Growth mixture models fitted with their variances kept positive, as an EM algorithm keeps them (Mplus 4, Nylund
   * et al.); otherwise any values that keep each class's covariance matrix positive definite (Mplus 2, Bauer & Curran).
   */
  nonnegative: boolean;
  sampleSizes: number[];
  replications: number;
  /** The models compared: from..to classes (Nylund et al.: 2 to 6). */
  from: number;
  to: number;
  /** Random starts and the best of them continued (Mplus STARTS = 70 7). */
  starts: number;
  final: number;
  /** The bootstrap likelihood ratio test (slow: bootstrap samples per test). */
  blrt: boolean;
  /**
   * A model that did not converge: the replication is left out ('drop'), or it is evidence for one class fewer
   * ('fewer': Nylund et al.'s rule for their factor and growth mixtures).
   */
  nonconverged: 'drop' | 'fewer';
  /** Replications with an improper solution (a negative variance, a correlation beyond ±1): kept, or left out (Bauer & Curran). */
  improper: 'keep' | 'drop';
  seed: number;
}

/** Nylund et al.'s 8-item, four-class population with equal classes (their Table 2, left). */
export const NYLUND_8_ITEMS: number[][] = [
  [0.85, 0.1, 0.1, 0.1],
  [0.85, 0.2, 0.2, 0.2],
  [0.1, 0.85, 0.1, 0.1],
  [0.2, 0.85, 0.2, 0.2],
  [0.1, 0.1, 0.85, 0.1],
  [0.2, 0.2, 0.85, 0.2],
  [0.1, 0.1, 0.1, 0.85],
  [0.2, 0.2, 0.2, 0.85],
];

export const CLASS_ENUM_DEFAULTS: ClassEnumDesign = {
  model: 'lca',
  scale: 'binary',
  shares: [0.25, 0.25, 0.25, 0.25],
  items: NYLUND_8_ITEMS,
  variances: NYLUND_8_ITEMS.map(() => 1),
  loadings: NYLUND_8_ITEMS.map(() => 1),
  factorVariance: 1,
  times: [0, 1, 2, 3],
  growth: [],
  skew: 0,
  kurtosis: 0,
  psiVar: 'invariant',
  psiCov: 'invariant',
  thetaAcross: 'invariant',
  nonnegative: false,
  nonconverged: 'drop',
  improper: 'keep',
  sampleSizes: [200, 500, 1000],
  replications: 100,
  from: 2,
  to: 6,
  starts: 70,
  final: 7,
  blrt: true,
  seed: 2007,
};

/** One replication's results, one entry per fitted number of classes (`classes`). */
export interface ClassEnumRep {
  ll: number[];
  npar: number[];
  entropy: number[];
  /** The classification entropy −Σ τ ln τ (for NEC, CLC and ICL-BIC). */
  en: number[];
  converged: number[];
  proper: number[];
  /** p values of the test of k − 1 classes against k (NaN at k = 1, or where not computed). */
  ncs: number[];
  lmr: number[];
  almr: number[];
  vuong: number[];
  blrt: number[];
}

export const IC_KEYS = ['aic', 'caic', 'bic', 'abic', 'nec', 'clc', 'iclbic'] as const;
export type IcKey = (typeof IC_KEYS)[number];
export const TEST_KEYS = ['ncs', 'lmr', 'almr', 'vuong', 'blrt'] as const;
export type TestKey = (typeof TEST_KEYS)[number];

export const IC_LABEL: Record<IcKey, string> = {
  aic: 'AIC',
  caic: 'CAIC',
  bic: 'BIC',
  abic: 'Adjusted BIC',
  nec: 'NEC',
  clc: 'CLC',
  iclbic: 'ICL-BIC',
};
export const TEST_LABEL: Record<TestKey, string> = {
  ncs: 'Naive χ²',
  lmr: 'VLMR (Mplus)',
  almr: 'Adjusted LMR',
  vuong: 'VLMR (Vuong)',
  blrt: 'BLRT',
};

/** The number of classes of the population. */
export const trueClasses = (d: ClassEnumDesign) => d.shares.length;

/** The numbers of classes R fits: from − 1 (the first test's null model; at least 1) to `to`. */
export const fittedClasses = (d: ClassEnumDesign) =>
  Array.from({ length: d.to - Math.max(1, d.from - 1) + 1 }, (_, i) => Math.max(1, d.from - 1) + i);

const finite = (xs: number[]) => xs.every((x) => Number.isFinite(x));

/** Why the design cannot run; null when it can. */
export function classEnumError(d: ClassEnumDesign): string | null {
  const K = d.shares.length;
  if (K < 1 || K > 8) return 'The population needs 1 to 8 classes.';
  if (d.shares.some((s) => !(s > 0))) return 'Every class needs a positive share.';
  if (Math.abs(d.shares.reduce((a, b) => a + b, 0) - 1) > 1e-6)
    return 'The class shares must add up to 1.';
  if (d.model === 'growth') {
    const T = d.times.length;
    if (T < 3 || T > 20 || !finite(d.times)) return 'Give 3 to 20 time scores.';
    if (d.growth.length !== K) return 'Every class needs its growth parameters.';
    for (const g of d.growth) {
      if (!finite([...g.alpha, ...g.psi, ...g.theta]) || g.theta.length !== T)
        return 'Every class needs two growth factor means, their (co)variances and a residual variance per time.';
      if (
        !(g.psi[0] > 0 && g.psi[2] > 0 && g.psi[1] ** 2 < g.psi[0] * g.psi[2]) ||
        g.theta.some((t) => !(t > 0))
      )
        return 'The growth factors’ covariance matrix and the residual variances must be positive.';
    }
    if ((d.skew !== 0 || d.kurtosis !== 0) && K > 1)
      return 'Nonnormal repeated measures are drawn for a one-class population only.';
    if (d.kurtosis < d.skew ** 2 - 2 + 1e-9 || Math.abs(d.skew) > 3 || d.kurtosis > 30)
      return 'This skew and kurtosis are out of reach (kurtosis must exceed skew² − 2).';
  } else {
    if (d.items.length < 2) return 'The population needs at least two items.';
    if (d.items.some((row) => row.length !== K)) return 'Every item needs a value for each class.';
    const binary = d.model === 'factor' || d.scale === 'binary';
    if (binary && d.items.some((row) => row.some((p) => !(p > 0 && p < 1))))
      return 'Item probabilities must lie between 0 and 1.';
    if (!binary) {
      if (d.items.some((row) => !finite(row))) return 'Every mean must be a number.';
      if (d.variances.length !== d.items.length || d.variances.some((v) => !(v > 0)))
        return 'Every item needs a positive variance.';
    }
    if (d.model === 'factor') {
      if (d.loadings.length !== d.items.length || !finite(d.loadings))
        return 'Every item needs a loading.';
      if (!(d.factorVariance > 0)) return 'The factor variance must be positive.';
    }
  }
  if (d.from < 1 || d.to > 10 || d.from >= d.to)
    return 'Compare from 1 to 10 classes, at least two models.';
  if (!d.sampleSizes.length) return 'Give at least one sample size.';
  if (d.final > d.starts) return 'The final-stage starts cannot outnumber the starts.';
  return null;
}

const num = (raw: unknown, lo: number, hi: number, dflt: number) => clampNum(raw, lo, hi, dflt);
const nums = (raw: unknown) =>
  Array.isArray(raw) ? raw.map(Number).filter((x) => Number.isFinite(x)) : [];
const across = (raw: unknown, dflt: Across) => oneOf(raw, ['invariant', 'varying'] as const, dflt);

function parseGrowthClass(raw: unknown): GrowthClass | null {
  if (!isObj(raw)) return null;
  const a = nums(raw.alpha);
  const p = nums(raw.psi);
  if (a.length !== 2 || p.length !== 3) return null;
  return { alpha: [a[0], a[1]], psi: [p[0], p[1], p[2]], theta: nums(raw.theta) };
}

/** A design from a project file or collaborator (null when unusable; errors are left to classEnumError). */
export function parseClassEnum(raw: unknown): ClassEnumDesign | null {
  if (!isObj(raw)) return null;
  const items = Array.isArray(raw.items) ? raw.items.map(nums) : [];
  const growth = Array.isArray(raw.growth) ? raw.growth.map(parseGrowthClass) : [];
  return {
    model: oneOf(raw.model, ['lca', 'growth', 'factor'] as const, 'lca'),
    scale: oneOf(raw.scale, ['binary', 'continuous'] as const, 'binary'),
    shares: nums(raw.shares),
    items,
    variances: nums(raw.variances),
    loadings: nums(raw.loadings),
    factorVariance: num(raw.factorVariance, 1e-6, 1e6, 1),
    times: nums(raw.times),
    growth: growth.filter((g): g is GrowthClass => g !== null),
    skew: num(raw.skew, -10, 10, 0),
    kurtosis: num(raw.kurtosis, -2, 100, 0),
    psiVar: across(raw.psiVar, 'invariant'),
    psiCov: across(raw.psiCov, 'invariant'),
    thetaAcross: across(raw.thetaAcross, 'invariant'),
    nonnegative: raw.nonnegative === true,
    sampleSizes: [...new Set(nums(raw.sampleSizes).map(Math.round))]
      .filter((n) => n >= 20 && n <= 100000)
      .sort((a, b) => a - b),
    replications: Math.round(num(raw.replications, 1, 5000, 100)),
    from: Math.round(num(raw.from, 1, 9, 2)),
    to: Math.round(num(raw.to, 2, 10, 6)),
    starts: Math.round(num(raw.starts, 1, 1000, 70)),
    final: Math.round(num(raw.final, 1, 1000, 7)),
    blrt: raw.blrt !== false,
    nonconverged: oneOf(raw.nonconverged, ['drop', 'fewer'] as const, 'drop'),
    improper: oneOf(raw.improper, ['keep', 'drop'] as const, 'keep'),
    seed: Math.round(num(raw.seed, 0, 2 ** 31 - 1, 1)),
  };
}

/**
 * The information criteria of a fit (Nylund et al. 2007, p. 545; Bauer & Curran 2003, p. 344): `en` is the
 * classification entropy −Σ τ ln τ, `ll1` the one-class log-likelihood (NEC = EN / (log L − log L₁), 1 for one class).
 */
export function informationCriteria(
  ll: number,
  npar: number,
  n: number,
  en: number,
  ll1: number,
  k: number,
): Record<IcKey, number> {
  const bic = -2 * ll + npar * Math.log(n);
  return {
    aic: -2 * ll + 2 * npar,
    caic: -2 * ll + npar * (Math.log(n) + 1),
    bic,
    abic: -2 * ll + npar * Math.log((n + 2) / 24),
    nec: k === 1 ? 1 : ll > ll1 ? en / (ll - ll1) : Infinity,
    clc: -2 * ll + 2 * en,
    iclbic: bic + 2 * en,
  };
}

export interface ClassEnumSummary {
  n: number;
  /** Replications run, and those summarised (the others had a model that did not converge, or an improper one). */
  reps: number;
  used: number;
  /** Per fitted k: the share of replications whose model converged, and of those, with a proper solution. */
  converged: number[];
  proper: number[];
  /** Table 7: per criterion, the share of replications whose lowest value is at each k (from..to). */
  ic: Record<IcKey, number[]>;
  /**
   * Table 8: per test, the share of replications selecting each k (from − 1..to): k − 1 at the first
   * non-significant test of k − 1 against k, `to` when every test is significant. Null when not computed.
   */
  pick: Record<TestKey, number[] | null>;
  /** Table 5: the rejection rate of the true K classes against K + 1 (null when K + 1 is not fitted). */
  typeI: Record<TestKey, number | null>;
  /** Table 6: the rejection rate of K − 1 classes against the true K (null when K − 1 is not fitted). */
  power: Record<TestKey, number | null>;
  /** The mean relative entropy at each fitted k. */
  entropy: number[];
}

/** The replications at one sample size, summarised as Nylund et al.'s Tables 5 to 8 and Bauer & Curran's 1 to 3. */
export function summariseClassEnum(
  d: ClassEnumDesign,
  n: number,
  reps: ClassEnumRep[],
  alpha = 0.05,
): ClassEnumSummary {
  const ks = fittedClasses(d);
  const at = (k: number) => ks.indexOf(k);
  const compared = ks.filter((k) => k >= d.from);
  const fewer = d.nonconverged === 'fewer';
  const used = reps.filter(
    (r) =>
      (fewer || r.converged.every((c) => c === 1)) &&
      (d.improper === 'keep' || r.proper.every((p, i) => p === 1 || r.converged[i] !== 1)),
  );
  const ok = (r: ClassEnumRep, k: number) => r.converged[at(k)] === 1;
  const share = (count: number) => (used.length ? count / used.length : NaN);
  const ic = Object.fromEntries(
    IC_KEYS.map((key) => {
      const counts = compared.map(() => 0);
      for (const r of used) {
        const ll1 = at(1) >= 0 ? r.ll[at(1)] : NaN;
        // (a model that did not converge is not a candidate)
        const v = compared.map((k) =>
          ok(r, k)
            ? informationCriteria(r.ll[at(k)], r.npar[at(k)], n, r.en[at(k)], ll1, k)[key]
            : Infinity,
        );
        const best = Math.min(...v);
        if (Number.isFinite(best)) counts[v.indexOf(best)]++;
      }
      return [key, counts.map(share)];
    }),
  ) as Record<IcKey, number[]>;
  const tested = compared.filter((k) => k >= 2);
  const firstK = tested[0] ?? d.from;
  // the p of k − 1 against k: with the 'fewer' rule, a k that did not converge counts as non-significant
  const pOf = (r: ClassEnumRep, key: TestKey, k: number) =>
    fewer && !ok(r, k) ? 1 : r[key][at(k)];
  const pick = Object.fromEntries(
    TEST_KEYS.map((key) => {
      const counts = Array.from({ length: d.to - firstK + 2 }, () => 0);
      let any = false;
      for (const r of used) {
        let chosen = d.to;
        for (const k of tested) {
          const p = pOf(r, key, k);
          // (the BLRT stops after the first non-significant test: a missing p ends the sequence there)
          if (!Number.isFinite(p)) {
            if (key === 'blrt') break;
            continue;
          }
          if (Number.isFinite(r[key][at(k)])) any = true;
          if (p > alpha) {
            chosen = k - 1;
            break;
          }
        }
        counts[chosen - (firstK - 1)]++;
      }
      return [key, any ? counts.map(share) : null];
    }),
  ) as Record<TestKey, number[] | null>;
  const rate = (k: number) =>
    Object.fromEntries(
      TEST_KEYS.map((key) => {
        if (at(k) < 0 || at(k - 1) < 0) return [key, null];
        const ps = used.map((r) => pOf(r, key, k)).filter((p) => Number.isFinite(p));
        if (!used.some((r) => Number.isFinite(r[key][at(k)]))) return [key, null];
        return [key, ps.length ? ps.filter((p) => p <= alpha).length / ps.length : null];
      }),
    ) as Record<TestKey, number | null>;
  const K = trueClasses(d);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  return {
    n,
    reps: reps.length,
    used: used.length,
    converged: ks.map((_, i) => mean(reps.map((r) => (r.converged[i] === 1 ? 1 : 0)))),
    proper: ks.map((_, i) =>
      mean(reps.filter((r) => r.converged[i] === 1).map((r) => (r.proper[i] === 1 ? 1 : 0))),
    ),
    ic,
    pick,
    typeI: rate(K + 1),
    power: rate(K),
    entropy: ks.map((_, i) =>
      mean(used.map((r) => r.entropy[i]).filter((x) => Number.isFinite(x))),
    ),
  };
}
