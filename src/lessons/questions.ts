// Asking statistical questions (after Lakens, Improving Your Statistical Inferences, chapter 5): how much a
// directional test saves in sample size, how often a significant result points the wrong way (a Type S error), and
// how risky a prediction is, as the chance that it comes true by luck.

import { bisect } from '../engine/stats';
import { dbinom, oneSamplePower, ptNoncentral, tCrit, tTestPower } from './inference';

/** Power of a one-sided one-sample t-test (pwr.t.test, alternative = "greater"). */
export function oneSamplePowerOneSided(n: number, d: number, alpha = 0.05): number {
  const df = n - 1;
  return 1 - ptNoncentral(tCrit(2 * alpha, df), df, d * Math.sqrt(n));
}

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
