// The simulations of the statistical-inference lessons (after Lakens, Improving Your Statistical Inferences): many
// studies run in a moment, from a fixed seed, so a lesson shows the same picture on every visit.
// - Which p-values a two-group study gives (chapter 1). Each simulated study's t statistic is drawn exactly as the
//   scores would give it, without drawing the scores: with n people per group and SD 1, the mean difference is
//   normal around the true difference d with variance 2/n, and the pooled variance is an independent χ² with
//   2n − 2 degrees of freedom divided by them.
// - What happens to 200 studies (chapter 2): the four outcomes and the positive predictive value, with Ioannidis's
//   (2005) bias.
// - Optional stopping (chapter 2): looking at the data after every batch and stopping at the first p below alpha.

import { bisect, mulberry32, tTestP } from '../engine/stats';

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
