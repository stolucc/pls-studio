// Analysing replication studies (after Lakens, Improving Your Statistical Inferences, chapter 17): the z-test of the
// difference between two effect sizes (Borenstein's formula 19.6–19.7, the same p as metafor's heterogeneity test),
// Fisher's test of two independent correlations, the small-telescopes inferiority test, and the sample size of one
// study at an alpha of 0.0025 against two studies at 0.05 (pwr.t.test's continuous n).

import { bisect, pnorm, qnorm } from '../engine/stats';
import { hedgesJ, ptNoncentral, tCrit, tTestPower } from './inference';
import type { EffectSize } from './meta';

/** escalc(measure = "SMD", di, n1i, n2i): Hedges' g from a reported Cohen's d, with metafor's variance. */
export function smdFromD(d: number, n1: number, n2: number): EffectSize {
  const g = hedgesJ(n1 + n2 - 2) * d;
  return { yi: g, vi: 1 / n1 + 1 / n2 + (g * g) / (2 * (n1 + n2)) };
}

export interface Difference {
  diff: number;
  se: number;
  z: number;
  p: number;
}

/** Z_diff = (δ₁ − δ₂) / √(V₁ + V₂), two-sided; Q of a fixed-effect meta-analysis of the two is z². */
export function effectDifference(a: EffectSize, b: EffectSize): Difference {
  const diff = a.yi - b.yi;
  const se = Math.sqrt(a.vi + b.vi);
  const z = diff / se;
  return { diff, se, z, p: 2 * pnorm(-Math.abs(z)) };
}

export interface CorrelationDifference extends Difference {
  z1: number;
  z2: number;
}

/** Fisher (1925): the difference between two independent correlations on the Fisher z scale (cocor's fisher1925). */
export function correlationDifference(
  r1: number,
  n1: number,
  r2: number,
  n2: number,
): CorrelationDifference {
  const z1 = Math.atanh(r1);
  const z2 = Math.atanh(r2);
  const d = effectDifference({ yi: z1, vi: 1 / (n1 - 3) }, { yi: z2, vi: 1 / (n2 - 3) });
  return { ...d, z1, z2 };
}

/** Equal n per group to detect r₁ versus r₂ with a two-sided z-test (the normal approximation pwrss rounds up). */
export function correlationDifferenceN(r1: number, r2: number, power: number, alpha = 0.05) {
  const q = Math.atanh(r1) - Math.atanh(r2);
  const k = qnorm(1 - alpha / 2) + qnorm(power);
  return (2 * k * k) / (q * q) + 3;
}

/** The two-sided interval of an estimate with variance vi at the given level. */
export function interval(es: EffectSize, level = 0.95): [number, number] {
  const half = qnorm(1 - (1 - level) / 2) * Math.sqrt(es.vi);
  return [es.yi - half, es.yi + half];
}

/**
 * Small telescopes (Simonsohn, 2015): the replication's effect is significantly smaller than d33 (the effect the
 * original study had 33% power to detect) when the upper end of its 90% interval lies below d33.
 */
export function smallTelescopes(replication: EffectSize, d33: number) {
  const upper = interval(replication, 0.9)[1];
  return { upper, rejected: upper < d33 };
}

/** Power of a one-sided (greater) two-sample t-test with n per group (pwr.t.test, alternative = "greater"). */
export function tTestPowerOneSided(n: number, d: number, alpha = 0.05): number {
  const df = 2 * n - 2;
  return 1 - ptNoncentral(tCrit(2 * alpha, df), df, d * Math.sqrt(n / 2));
}

/** pwr.t.test's continuous n per group for a two-sample t-test, two-sided or one-sided. */
export function sampleSizePerGroup(d: number, power: number, alpha: number, sides: 1 | 2) {
  const powerAt = sides === 2 ? tTestPower : tTestPowerOneSided;
  // start from the normal approximation and widen until the bracket holds the root
  const z = qnorm(1 - alpha / sides) + qnorm(power);
  const guess = 2 * (z / d) ** 2;
  let hi = guess + 10;
  while (powerAt(hi, d, alpha) < power) hi *= 2;
  return bisect((n) => powerAt(n, d, alpha) - power, 2.0001, hi, 1e-7);
}

export interface AlphaComparison {
  /** Total sample size of one study at the low alpha (both groups, unrounded). */
  one: number;
  /** Total sample size of each of the two studies at 0.05. */
  each: number;
  /** one / (2 × each): below 1, the single study is cheaper. */
  ratio: number;
}

/** One study at alpha 0.0025 against two studies at 0.05, both with the same power (Lakens's fig-alphalevels). */
export function oneOrTwoStudies(d: number, power: number, sides: 1 | 2): AlphaComparison {
  const one = 2 * sampleSizePerGroup(d, power, 0.0025, sides);
  const each = 2 * sampleSizePerGroup(d, power, 0.05, sides);
  return { one, each, ratio: one / (2 * each) };
}

/**
 * The ratios of Lakens's fig-alphalevels at d = 0.1, 0.2, …, 3.0, from pwr.t.test in R (solving 240 sample sizes
 * takes seconds in the browser, so the figure is drawn from this table; the tests recompute points of it).
 */
export const RATIO_D = Array.from({ length: 30 }, (_, i) => (i + 1) / 10);

export const ALPHA_RATIOS: Record<1 | 2, Record<'70' | '80' | '90' | '95', number[]>> = {
  2: {
    '70': [
      1.0198, 1.0202, 1.0208, 1.0216, 1.0226, 1.0238, 1.025, 1.0262, 1.0273, 1.0282, 1.0289, 1.0293,
      1.0293, 1.0288, 1.0279, 1.0264, 1.0244, 1.0218, 1.0186, 1.0149, 1.0108, 1.0062, 1.0012,
      0.9959, 0.9903, 0.9845, 0.9785, 0.9724, 0.9663, 0.9602,
    ],
    '80': [
      0.9517, 0.9522, 0.9529, 0.9539, 0.9551, 0.9565, 0.958, 0.9597, 0.9615, 0.9632, 0.965, 0.9666,
      0.9681, 0.9693, 0.9703, 0.971, 0.9713, 0.9712, 0.9706, 0.9697, 0.9683, 0.9665, 0.9643, 0.9617,
      0.9588, 0.9556, 0.952, 0.9483, 0.9443, 0.9402,
    ],
    '90': [
      0.882, 0.8824, 0.8831, 0.8841, 0.8853, 0.8867, 0.8884, 0.8902, 0.8922, 0.8943, 0.8966, 0.8988,
      0.9011, 0.9034, 0.9055, 0.9076, 0.9095, 0.9112, 0.9127, 0.914, 0.9149, 0.9156, 0.9159, 0.9159,
      0.9156, 0.915, 0.9141, 0.9129, 0.9114, 0.9097,
    ],
    '95': [
      0.8386, 0.839, 0.8397, 0.8405, 0.8417, 0.843, 0.8446, 0.8464, 0.8484, 0.8505, 0.8527, 0.8551,
      0.8576, 0.8601, 0.8626, 0.8651, 0.8676, 0.87, 0.8722, 0.8744, 0.8764, 0.8782, 0.8797, 0.8811,
      0.8822, 0.883, 0.8836, 0.8839, 0.8839, 0.8837,
    ],
  },
  1: {
    '70': [
      1.1795, 1.18, 1.181, 1.1823, 1.1838, 1.1855, 1.1872, 1.189, 1.1906, 1.1918, 1.1927, 1.1929,
      1.1925, 1.1912, 1.189, 1.1858, 1.1815, 1.1762, 1.1699, 1.1627, 1.1547, 1.1459, 1.1365, 1.1266,
      1.1165, 1.1061, 1.0955, 1.085, 1.0745, 1.0642,
    ],
    '80': [
      1.0768, 1.0775, 1.0785, 1.0799, 1.0816, 1.0836, 1.0858, 1.0883, 1.0908, 1.0933, 1.0958,
      1.0981, 1.1001, 1.1018, 1.103, 1.1036, 1.1037, 1.103, 1.1016, 1.0994, 1.0965, 1.0928, 1.0885,
      1.0835, 1.078, 1.0719, 1.0655, 1.0587, 1.0516, 1.0444,
    ],
    '90': [
      0.9762, 0.9767, 0.9777, 0.979, 0.9806, 0.9826, 0.9848, 0.9874, 0.9901, 0.993, 0.9961, 0.9992,
      1.0024, 1.0056, 1.0086, 1.0115, 1.0141, 1.0165, 1.0185, 1.02, 1.0211, 1.0218, 1.0219, 1.0215,
      1.0205, 1.0191, 1.0171, 1.0147, 1.0118, 1.0086,
    ],
    '95': [
      0.9158, 0.9164, 0.9172, 0.9184, 0.9198, 0.9216, 0.9237, 0.926, 0.9286, 0.9315, 0.9345, 0.9377,
      0.941, 0.9444, 0.9478, 0.9513, 0.9547, 0.958, 0.9611, 0.9641, 0.9668, 0.9692, 0.9713, 0.973,
      0.9744, 0.9754, 0.9759, 0.976, 0.9757, 0.975,
    ],
  },
};
