// Tolerances for Monte Carlo cards checked against published simulation tables. Both sides are random: the
// paper's figure carries its own Monte Carlo error, the card's another one from different random numbers. A
// tolerance set by hand at the size that one seed happened to pass fails by chance once the random numbers change
// (they did in e25d260); one derived from the two Monte Carlo errors does not, so long as it allows for the number
// of comparisons a test file makes.

import { qnorm } from '../../engine/stats';

/**
 * The z for one of `k` comparisons, so that all `k` pass together with probability .95 when the card and the
 * paper differ only by Monte Carlo error (Bonferroni, two-sided).
 */
export function familyZ(k: number): number {
  if (!(k >= 1)) throw new Error(`familyZ: k must be at least 1 (got ${k})`);
  return -qnorm(0.025 / k);
}

/**
 * Tolerance for a proportion from `ours` replications against a published one from `theirs`: familyZ(k) standard
 * errors of the difference of two independent proportions, p(1 − p) floored at `floor` (a proportion near 0 or 1
 * has a Monte Carlo SE no smaller than that floor allows).
 */
export function proportionTolerance(
  p: number,
  ours: number,
  theirs: number,
  k: number,
  floor = 0.01,
): number {
  return familyZ(k) * Math.sqrt(Math.max(p * (1 - p), floor) * (1 / ours + 1 / theirs));
}
