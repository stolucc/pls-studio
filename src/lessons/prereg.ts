// Preregistration (after Lakens, Improving Your Statistical Inferences, chapter 13): what choosing a test after seeing
// the data does to the Type 1 error rate, the sensitivity and equivalence-test power of Lakens's preregistered
// comparison of Brad Pitt's 62 and Edward Norton's 39 films, and the evaluation rule a preregistration spells out.

import { bisect } from '../engine/stats';
import { ptNoncentral, tCrit } from './inference';

/**
 * Bakan's flexible test: a two-sided p below `window` but above alpha is reported one-sided (halved). If the
 * direction may be chosen after seeing the data, every two-sided p below `window` becomes a claim; if only the
 * predicted direction counts, half of the extra results do.
 */
export function flexibleOneSided(
  alpha = 0.05,
  window = 0.1,
): { anyDirection: number; predicted: number } {
  return { anyDirection: window, predicted: alpha + (window - alpha) / 2 };
}

/** Power of a two-sided Student t-test with groups of n₁ and n₂ for a true d (G*Power's two-group t-test). */
export function tTestPowerUnequal(n1: number, n2: number, d: number, alpha = 0.05): number {
  const df = n1 + n2 - 2;
  const tc = tCrit(alpha, df);
  const ncp = d / Math.sqrt(1 / n1 + 1 / n2);
  return 1 - ptNoncentral(tc, df, ncp) + ptNoncentral(-tc, df, ncp);
}

/** G*Power's sensitivity analysis: the d detected with the given power, with its noncentrality and critical t. */
export function sensitivityUnequal(n1: number, n2: number, power: number, alpha = 0.05) {
  const d = bisect((x) => tTestPowerUnequal(n1, n2, x, alpha) - power, 0, 20, 1e-12);
  return { d, ncp: d / Math.sqrt(1 / n1 + 1 / n2), tCrit: tCrit(alpha, n1 + n2 - 2) };
}

export type Evaluation = 'corroborated' | 'falsified' | 'inconclusive';

/**
 * Lakens's preregistered evaluation of an equivalence prediction: corroborated when the equivalence test is
 * significant and the null hypothesis test is not; falsified when the null hypothesis test is significant (also when
 * both are: an effect too small to matter still contradicts "equally good"); inconclusive otherwise.
 */
export function evaluateEquivalence(tostP: number, nhstP: number, alpha: number): Evaluation {
  if (nhstP < alpha) return 'falsified';
  return tostP < alpha ? 'corroborated' : 'inconclusive';
}
