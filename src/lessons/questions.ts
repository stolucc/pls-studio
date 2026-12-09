// Asking statistical questions (after Lakens, Improving Your Statistical Inferences, chapter 5): how much a
// directional test saves in sample size, how often a significant result points the wrong way (a Type S error), and
// how risky a prediction is, as the chance that it comes true by luck.

import { bisect } from '../engine/stats';
import {
  dbinom,
  oneSamplePower,
  oneSamplePowerOneSided,
  ptNoncentral,
  tCrit,
  tTestPower,
} from './inference';

/** The continuous n at which a one-sample t-test reaches the power, as pwr.t.test solves it. */
export function oneSampleN(d: number, power: number, sides: 1 | 2, alpha = 0.05): number {
  const powerAt = (n: number) =>
    sides === 2 ? oneSamplePower(n, d, alpha) : oneSamplePowerOneSided(n, d, alpha);
  return bisect((n) => powerAt(n) - power, 2 + 1e-9, 1e7, 1e-10);
}

/** n for a directional test over n for a non-directional one with the same power (Lakens's figure 5.4). */
export const directionalRatio = (d: number, power: number, alpha = 0.05) =>
  oneSampleN(d, power, 1, alpha) / oneSampleN(d, power, 2, alpha);

/**
 * A two-sided two-sample t-test with n per group and true effect d > 0: its power, and the share of significant
 * results in the wrong direction (Gelman and Carlin's Type S error).
 */
export function typeS(d: number, n: number, alpha = 0.05): { power: number; typeS: number } {
  const df = 2 * n - 2;
  const tc = tCrit(alpha, df);
  const wrong = ptNoncentral(-tc, df, d * Math.sqrt(n / 2));
  const power = tTestPower(n, d, alpha);
  return { power, typeS: wrong / power };
}

/**
 * Meehl's weather forecasts as chances of a lucky hit, if it rains on any day with probability 7/30 independently:
 * rain some time in April, rain on exactly 7 days, and rain on 7 named days given that it rains on 7.
 */
export function luckyHits(): { someRain: number; sevenDays: number; namedDays: number } {
  const p = 7 / 30;
  // C(30, 7) = 2 035 800 ways to pick the rainy days
  const ways = dbinom(7, 30, 0.5) * 2 ** 30;
  return {
    someRain: 1 - (1 - p) ** 30,
    sevenDays: dbinom(7, 30, p),
    namedDays: 1 / ways,
  };
}

/**
 * Lakens's figure 5.4 as drawn in the lesson: directionalRatio at d = 0.1 to 3.0 in 15 steps, from pwr.t.test in R
 * (solving the 90 sample sizes takes seconds in the browser; the tests recompute points of the table).
 */
export const RATIO_DS = Array.from({ length: 15 }, (_, i) => 0.1 + (i * 2.9) / 14);

export const DIRECTIONAL_RATIOS: Record<'50' | '80' | '95', number[]> = {
  '50': [
    0.7044, 0.7048, 0.7072, 0.7132, 0.7227, 0.7342, 0.746, 0.757, 0.7669, 0.7756, 0.7833, 0.79,
    0.7959, 0.8012, 0.8058,
  ],
  '80': [
    0.7875, 0.7859, 0.7831, 0.7801, 0.778, 0.7775, 0.7788, 0.7817, 0.7857, 0.7902, 0.7949, 0.7994,
    0.8038, 0.808, 0.8118,
  ],
  '95': [
    0.8326, 0.8311, 0.8281, 0.824, 0.8195, 0.8151, 0.8114, 0.8089, 0.8077, 0.8077, 0.8085, 0.8101,
    0.8121, 0.8143, 0.8167,
  ],
};
