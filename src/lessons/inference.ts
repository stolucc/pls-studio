// The simulations of the statistical-inference lessons (after Lakens, Improving Your Statistical Inferences): many
// studies run in a moment, from a fixed seed, so a lesson shows the same picture on every visit.
// - Which p-values a two-group study gives (chapter 1). Each simulated study's t statistic is drawn exactly as the
//   scores would give it, without drawing the scores: with n people per group and SD 1, the mean difference is
//   normal around the true difference d with variance 2/n, and the pooled variance is an independent χ² with
//   2n − 2 degrees of freedom divided by them.
// - What happens to 200 studies (chapter 2): the four outcomes and the positive predictive value, with Ioannidis's
//   (2005) bias.
// - Optional stopping (chapter 2): looking at the data after every batch and stopping at the first p below alpha.
// - Likelihoods (chapter 3): the binomial likelihood of a coin or of a set of studies, and the likelihood of a true
//   difference given an observed t (the noncentral t density).
// - Bayesian statistics (chapter 4): beta priors and posteriors of a binomial probability, the Savage–Dickey Bayes
//   factor, credible intervals, and prior odds times Bayes factor.
// - Effect sizes (chapter 6): the d and r families, their conversions and bias corrections, interaction effects,
//   and the inflation of effect sizes selected for significance.
// - Confidence intervals (chapter 7): intervals for a mean, a prediction, a standard deviation and Cohen's d (by
//   the noncentral t), capture percentages, and t-test power.

import {
  bisect,
  chisqCdf,
  incBeta,
  lnGamma,
  mulberry32,
  pnorm,
  qnorm,
  tTestP,
} from '../engine/stats';

/** A seeded source of standard normal and gamma draws. */
export function randomSource(seed: number) {
  const u = mulberry32(seed);
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let a = 0;
    while (a === 0) a = u();
    const r = Math.sqrt(-2 * Math.log(a));
    const th = 2 * Math.PI * u();
    spare = r * Math.sin(th);
    return r * Math.cos(th);
  };
  // Marsaglia & Tsang (2000) for shape ≥ 1
  const gamma = (shape: number) => {
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (;;) {
      const x = normal();
      const v = (1 + c * x) ** 3;
      if (v <= 0) continue;
      const w = u();
      if (Math.log(w) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  };
  return { uniform: u, normal, gamma };
}

/** Two-sided p-values of `sims` two-group studies (independent t-test, n per group, true standardised difference d). */
export function simulatePValues(n: number, d: number, sims: number, seed: number): Float64Array {
  const r = randomSource(seed);
  const df = 2 * n - 2;
  const se = Math.sqrt(2 / n);
  const out = new Float64Array(sims);
  for (let i = 0; i < sims; i++) {
    const diff = d + se * r.normal();
    // χ²(df) = 2 · Gamma(df / 2)
    const s2 = (2 * r.gamma(df / 2)) / df;
    out[i] = tTestP(diff / (Math.sqrt(s2) * se), df);
  }
  return out;
}

/** Counts of values in `bars` equal bins of [lo, hi). */
export function histogram(values: ArrayLike<number>, bars: number, lo = 0, hi = 1): number[] {
  const out = new Array<number>(bars).fill(0);
  const w = (hi - lo) / bars;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < lo || v > hi) continue;
    out[Math.min(bars - 1, Math.floor((v - lo) / w))]++;
  }
  return out;
}

/** Share of values below alpha. */
export const shareBelow = (values: ArrayLike<number>, alpha: number) => {
  let k = 0;
  for (let i = 0; i < values.length; i++) if (values[i] < alpha) k++;
  return k / values.length;
};

/** Two-sided critical t of `df` degrees of freedom at `alpha`. */
export const tCrit = (alpha: number, df: number) =>
  bisect((t) => tTestP(t, df) - alpha, 0, 1000, 1e-12);

/** The smallest observed standardised difference that is significant (two groups of n, SD 1): Lakens's 0.4 for n = 50. */
export const criticalDifference = (n: number, alpha: number) =>
  tCrit(alpha, 2 * n - 2) * Math.sqrt(2 / n);

export interface StudyOutcomes {
  truePositive: number;
  falsePositive: number;
  trueNegative: number;
  falseNegative: number;
  /** Share of significant results that are true: TP / (TP + FP). */
  ppv: number;
}

/**
 * What `studies` studies give in the long run: P(H1 true) = pH1, the power, the alpha level, and `bias` (Ioannidis's
 * u, the share of analyses that would not have been significant but are reported as significant anyway: p-hacking).
 */
export function studyOutcomes(
  studies: number,
  pH1: number,
  power: number,
  alpha: number,
  bias = 0,
): StudyOutcomes {
  const h1 = studies * pH1;
  const h0 = studies - h1;
  // Of the H1 studies, the significant ones plus the biased share of the rest; of the H0 studies, the same
  const truePositive = h1 * (power + bias * (1 - power));
  const falsePositive = h0 * (alpha + bias * (1 - alpha));
  return {
    truePositive,
    falsePositive,
    trueNegative: h0 - falsePositive,
    falseNegative: h1 - truePositive,
    ppv: truePositive + falsePositive > 0 ? truePositive / (truePositive + falsePositive) : 0,
  };
}

export interface StoppingResult {
  /** Share of studies with p below alpha at each look (each look on its own). */
  perLook: number[];
  /** Share of studies that ever reach p below alpha (and stop there). */
  overall: number;
  /** The p-value each study reports: the first below alpha, else the last look's. */
  reported: Float64Array;
}

/**
 * Optional stopping with no true effect: two groups grow to n each, a t-test after each of `looks` equally spaced
 * batches, stopping at the first p below alpha.
 */
export function optionalStopping(
  n: number,
  looks: number,
  alpha: number,
  sims: number,
  seed: number,
  d = 0,
): StoppingResult {
  const r = randomSource(seed);
  const at = Array.from({ length: looks }, (_, k) => Math.ceil((n * (k + 1)) / looks));
  const hits = new Array<number>(looks).fill(0);
  const reported = new Float64Array(sims);
  let ever = 0;
  for (let s = 0; s < sims; s++) {
    let sx = 0;
    let sxx = 0;
    let sy = 0;
    let syy = 0;
    let m = 0;
    let stopped = false;
    let last = 1;
    for (let k = 0; k < looks; k++) {
      for (; m < at[k]; m++) {
        const x = r.normal();
        const y = r.normal() + d;
        sx += x;
        sxx += x * x;
        sy += y;
        syy += y * y;
      }
      const vx = (sxx - (sx * sx) / m) / (m - 1);
      const vy = (syy - (sy * sy) / m) / (m - 1);
      const t = (sy / m - sx / m) / Math.sqrt((vx + vy) / m);
      const p = tTestP(t, 2 * m - 2);
      if (p < alpha) {
        hits[k]++;
        if (!stopped) {
          stopped = true;
          reported[s] = p;
        }
      }
      last = p;
    }
    if (stopped) ever++;
    else reported[s] = last;
  }
  return { perLook: hits.map((h) => h / sims), overall: ever / sims, reported };
}

/** Pocock's (1977) constant nominal alpha per look that keeps the overall two-sided Type 1 error at 0.05. */
export const POCOCK_05: Record<number, number> = { 2: 0.0294, 3: 0.0221, 4: 0.0182, 5: 0.0158 };

/** Binomial probability of k successes in n trials with success probability p (R's dbinom). */
export function dbinom(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return 0;
  // (0^0 = 1: at p = 0 or 1 only all failures or all successes are possible)
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const logChoose = lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1);
  return Math.exp(logChoose + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

export interface MixedResults {
  /** Probability of exactly k significant results under H0 (each study significant with probability alpha). */
  h0: number;
  /** The same under H1 (each study significant with probability equal to the power). */
  h1: number;
  /** h1 / h0: how much more likely the set of results is under H1. */
  lr: number;
}

/** Lakens & Etz (2017): k significant results in a set of `studies`, under H0 and under H1. */
export function mixedResults(
  studies: number,
  k: number,
  alpha: number,
  power: number,
): MixedResults {
  const h0 = dbinom(k, studies, alpha);
  const h1 = dbinom(k, studies, power);
  return { h0, h1, lr: h1 / h0 };
}

/** Royall's (1997) benchmarks for a likelihood ratio (either way round): 8 moderately strong, 32 strong. */
export function royall(lr: number): 'no' | 'weak' | 'moderate' | 'strong' {
  const r = lr >= 1 ? lr : 1 / lr;
  if (!Number.isFinite(r) || r >= 32) return 'strong';
  if (r >= 8) return 'moderate';
  return r > 1 ? 'weak' : 'no';
}

/**
 * Density of the noncentral t distribution (R's dt(t, df, ncp)). T = (Z + ncp) / S with S² = χ²(df) / df, so the
 * density is the normal density of t·s − ncp, times s, averaged over the distribution of S: one integral over s,
 * by Simpson's rule on the range where S has its mass.
 */
export function dtNoncentral(t: number, df: number, ncp: number): number {
  const logC = Math.LN2 + (df / 2) * Math.log(df / 2) - lnGamma(df / 2);
  const densityS = (s: number) =>
    s <= 0 ? 0 : Math.exp(logC + (df - 1) * Math.log(s) - (df * s * s) / 2);
  const phi = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  const f = (s: number) => densityS(s) * s * phi(t * s - ncp);
  // S is near 1 with SD about 1 / √(2 df); a long upper range for few degrees of freedom
  const hi = Math.max(6, 1 + 15 / Math.sqrt(2 * df));
  const steps = 4000;
  const h = hi / steps;
  let sum = f(0) + f(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return (sum * h) / 3;
}

/** Likelihood of a true standardised difference d, given t observed in two groups of n (the noncentral t density). */
export const tLikelihood = (t: number, n: number, d: number) =>
  dtNoncentral(t, 2 * n - 2, d * Math.sqrt(n / 2));

/** Beta density (R's dbeta); Infinity at an edge where a shape below 1 makes it unbounded. */
export function dbeta(x: number, a: number, b: number): number {
  if (x < 0 || x > 1) return 0;
  const logB = lnGamma(a) + lnGamma(b) - lnGamma(a + b);
  // (x^0 = 1 at the edges, as in R)
  const left = a === 1 ? 0 : (a - 1) * Math.log(x);
  const right = b === 1 ? 0 : (b - 1) * Math.log(1 - x);
  return Math.exp(left + right - logB);
}

/** Beta quantile (R's qbeta), by bisection on the regularised incomplete beta. */
export const qbeta = (q: number, a: number, b: number) =>
  bisect((x) => incBeta(x, a, b) - q, 0, 1, 1e-13);

export interface BetaUpdate {
  /** Posterior shapes: prior α plus heads, prior β plus tails. */
  a: number;
  b: number;
  mean: number;
  /** Central 95% credible interval. */
  lower: number;
  upper: number;
  /**
   * Savage–Dickey: posterior density over prior density at p0, how much more (above 1) or less (below 1) one believes
   * in the point hypothesis p = p0 after the data. As a Bayes factor of p = p0 against the prior model, BF01.
   */
  bf01: number;
}

/** Updates a Beta(a, b) prior with x heads in n flips. */
export function betaUpdate(a: number, b: number, n: number, x: number, p0: number): BetaUpdate {
  const pa = a + x;
  const pb = b + n - x;
  return {
    a: pa,
    b: pb,
    mean: pa / (pa + pb),
    lower: qbeta(0.025, pa, pb),
    upper: qbeta(0.975, pa, pb),
    bf01: dbeta(p0, pa, pb) / dbeta(p0, a, b),
  };
}

/** Posterior probability of H1 from its prior probability and BF10 (posterior odds = BF10 × prior odds). */
export function posteriorProbability(prior: number, bf10: number): number {
  const odds = (prior / (1 - prior)) * bf10;
  return odds / (1 + odds);
}

/** Probability of superiority (McGraw & Wong's common language effect size): Φ(d / √2). */
export const superiority = (d: number) => pnorm(d / Math.SQRT2);

/** Cohen's U3: the share of the higher group above the lower group's mean, Φ(d). */
export const cohenU3 = (d: number) => pnorm(d);

/** Overlap of two normal distributions d standard deviations apart: 2 Φ(−|d| / 2). */
export const overlap = (d: number) => 2 * pnorm(-Math.abs(d) / 2);

/** Number needed to treat at control event rate `cer` (Furukawa & Leucht 2011, as in Magnusson's visualisation). */
export const numberNeeded = (d: number, cer: number) => 1 / (pnorm(d + qnorm(cer)) - cer);

/** A correlation as Cohen's d for two equal groups: 2r / √(1 − r²). */
export const rToD = (r: number) => (2 * r) / Math.sqrt(1 - r * r);

/** Cohen's d of two equal groups as a (point-biserial) correlation: d / √(d² + 4). */
export const dToR = (d: number) => d / Math.sqrt(d * d + 4);

/** Cohen's d_s from an independent-samples t: t √(1/n1 + 1/n2). */
export const dFromT = (t: number, n1: number, n2: number) => t * Math.sqrt(1 / n1 + 1 / n2);

/** Hedges's exact small-sample correction J(df) = Γ(df/2) / (√(df/2) Γ((df − 1)/2)); g = J · d. */
export const hedgesJ = (df: number) =>
  Math.exp(lnGamma(df / 2) - 0.5 * Math.log(df / 2) - lnGamma((df - 1) / 2));

/** Partial eta squared from F and its degrees of freedom (fixed factors). */
export const etaPartial = (F: number, df1: number, df2: number) => (F * df1) / (F * df1 + df2);

/** Partial epsilon squared: (F − 1) / (F + df2 / df1). */
export const epsilonPartial = (F: number, df1: number, df2: number) => (F - 1) / (F + df2 / df1);

/** Partial omega squared: (F − 1) / (F + (df2 + 1) / df1). */
export const omegaPartial = (F: number, df1: number, df2: number) =>
  (F - 1) / (F + (df2 + 1) / df1);

/**
 * Cohen's f of the interaction in a 2 × 2 design of cell means m[a][b] with common SD σ: the SD of the cells' interaction
 * effects (cell mean minus grand mean, minus the two marginal effects) divided by σ (Maxwell & Delaney 2004).
 */
export function interactionF(m: number[][], sd: number): number {
  const grand = (m[0][0] + m[0][1] + m[1][0] + m[1][1]) / 4;
  const row = [0, 1].map((a) => (m[a][0] + m[a][1]) / 2);
  const col = [0, 1].map((b) => (m[0][b] + m[1][b]) / 2);
  let ss = 0;
  for (const a of [0, 1]) {
    for (const b of [0, 1]) {
      const e = m[a][b] - (grand + (row[a] - grand) + (col[b] - grand));
      ss += e * e;
    }
  }
  return Math.sqrt(ss / 4) / sd;
}

/** Observed Cohen's d_s of `sims` two-group studies (n per group, true δ), drawn as simulatePValues draws its t. */
export function simulateEffects(
  n: number,
  delta: number,
  sims: number,
  seed: number,
): Float64Array {
  const r = randomSource(seed);
  const df = 2 * n - 2;
  const se = Math.sqrt(2 / n);
  const out = new Float64Array(sims);
  for (let i = 0; i < sims; i++) {
    const diff = delta + se * r.normal();
    const s2 = (2 * r.gamma(df / 2)) / df;
    out[i] = diff / Math.sqrt(s2);
  }
  return out;
}

/**
 * Distribution function of the noncentral t (R's pt(t, df, ncp)): P(T ≤ t) = E[Φ(t·S − ncp)] over S² = χ²(df) / df, one
 * integral by Simpson's rule as in dtNoncentral.
 */
export function ptNoncentral(t: number, df: number, ncp: number): number {
  const logC = Math.LN2 + (df / 2) * Math.log(df / 2) - lnGamma(df / 2);
  const f = (s: number) =>
    s <= 0 ? 0 : Math.exp(logC + (df - 1) * Math.log(s) - (df * s * s) / 2) * pnorm(t * s - ncp);
  const hi = Math.max(6, 1 + 15 / Math.sqrt(2 * df));
  const steps = 4000;
  const h = hi / steps;
  let sum = f(0) + f(hi);
  for (let i = 1; i < steps; i++) sum += (i % 2 ? 4 : 2) * f(i * h);
  return Math.min(1, Math.max(0, (sum * h) / 3));
}

/** Confidence interval for Cohen's d_s of two groups, by inverting the noncentral t in its noncentrality (as MBESS). */
export function dInterval(d: number, n1: number, n2: number, level = 0.95): [number, number] {
  const df = n1 + n2 - 2;
  const k = Math.sqrt(1 / n1 + 1 / n2);
  const t = d / k;
  const a = (1 - level) / 2;
  const span = Math.abs(t) + 40;
  const lower = bisect((ncp) => ptNoncentral(t, df, ncp) - (1 - a), t - span, t + span, 1e-9);
  const upper = bisect((ncp) => ptNoncentral(t, df, ncp) - a, t - span, t + span, 1e-9);
  return [lower * k, upper * k];
}

/** Power of a two-sided two-sample t-test with n per group for a true d (R's power.t.test, strict = TRUE). */
export function tTestPower(n: number, d: number, alpha = 0.05): number {
  const df = 2 * n - 2;
  const tc = tCrit(alpha, df);
  const ncp = d * Math.sqrt(n / 2);
  return 1 - ptNoncentral(tc, df, ncp) + ptNoncentral(-tc, df, ncp);
}

/** Smallest whole n per group with at least the given power (pwr.t.test's n, rounded up). */
export function tTestSampleSize(d: number, power: number, alpha = 0.05): number {
  // pwr solves for a continuous n; its rounding up is the first whole n reaching the power, found by bisection
  let lo = 2;
  let hi = 2;
  while (tTestPower(hi, d, alpha) < power) hi *= 2;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (tTestPower(mid, d, alpha) >= power) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Chi-square quantile (R's qchisq), by bisection on the regularised incomplete gamma. */
export const qchisq = (p: number, df: number) =>
  bisect((x) => chisqCdf(x, df) - p, 0, df + 50 * Math.sqrt(2 * df) + 100, 1e-12);

/** Confidence interval for a standard deviation from n observations (the chi-square interval of Lakens's chunk). */
export function sdInterval(sd: number, n: number, level = 0.95): [number, number] {
  const a = (1 - level) / 2;
  return [
    sd * Math.sqrt((n - 1) / qchisq(1 - a, n - 1)),
    sd * Math.sqrt((n - 1) / qchisq(a, n - 1)),
  ];
}

/** Confidence interval for a mean: M ± t(df, 1 − α/2) · SD / √n. */
export function meanInterval(m: number, sd: number, n: number, level = 0.95): [number, number] {
  const h = tCrit(1 - level, n - 1) * (sd / Math.sqrt(n));
  return [m - h, m + h];
}

/** Prediction interval for one future observation: M ± t(df, 1 − α/2) · SD · √(1 + 1/n). */
export function predictionInterval(
  m: number,
  sd: number,
  n: number,
  level = 0.95,
): [number, number] {
  const h = tCrit(1 - level, n - 1) * sd * Math.sqrt(1 + 1 / n);
  return [m - h, m + h];
}

/** Share of future sample means (true μ, σ, n) inside the interval [lo, hi]: the capture percentage of one interval. */
export const capture = (lo: number, hi: number, mu: number, sigma: number, n: number) =>
  pnorm((hi - mu) / (sigma / Math.sqrt(n))) - pnorm((lo - mu) / (sigma / Math.sqrt(n)));

/** Means of `sims` samples of n from N(μ, σ) with their 95% (or `level`) t intervals. */
export function sampleIntervals(
  n: number,
  mu: number,
  sigma: number,
  sims: number,
  seed: number,
  level = 0.95,
): { mean: number; lo: number; hi: number }[] {
  const r = randomSource(seed);
  const tc = tCrit(1 - level, n - 1);
  const out: { mean: number; lo: number; hi: number }[] = [];
  for (let s = 0; s < sims; s++) {
    let sum = 0;
    let sq = 0;
    for (let i = 0; i < n; i++) {
      const x = mu + sigma * r.normal();
      sum += x;
      sq += x * x;
    }
    const m = sum / n;
    const sd = Math.sqrt((sq - n * m * m) / (n - 1));
    const h = (tc * sd) / Math.sqrt(n);
    out.push({ mean: m, lo: m - h, hi: m + h });
  }
  return out;
}
