// Manly & Navarro Alberto (2020), Randomization, Bootstrap and Monte Carlo Methods in Biology, 4th ed.:
// - Example 7.1 (Table 7.1, ants eaten by 24 lizards in four months): the one-factor ANOVA (Table 7.3, F = 1.64 on
//   3 and 20 df, p = .211), Levene's test on absolute deviations from the medians (L = 1.51, p = .243) and the
//   randomization test of F (p = .189 from the observed value and 4999 random reallocations to months).
//   The book's Bartlett statistic, B = 44.69, is not compared: its equation (7.1) multiplies the statistic by
//   Bartlett's correction C instead of dividing by it (44.69 = 36.122 × C², C = 1.1123); the card gives Bartlett's
//   (1937) 36.122, as R's bartlett.test.
// - Example 8.1 (Table 8.1, Hk 1.00 gene frequencies of 18 E. editha colonies and 1/altitude): the regression
//   Y = 10.65 + 29.15X, SE(b) = 6.04, and the randomization test of b/SE(b) (p = .0004 from 5000 values). With one
//   predictor b/SE(b) is a monotone function of r, so the permutation test of the correlation is the same test.
// The book's p-values are Monte Carlo estimates from 5000 values: the card's (from more resamples) must lie within
// four standard errors of the book's resampling.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { anovaR, correlationR } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const MONTHS = ['June', 'July', 'August', 'September'];
// Table 7.1, milligrams of dry biomass of ants per stomach, by month.
const ANTS: number[][] = [
  [13, 242, 105],
  [8, 59, 20, 2, 245],
  [515, 488, 88, 233, 50, 600, 82, 40, 52, 1889],
  [18, 44, 21, 5, 6, 0],
];
const lizards: Dataset = {
  names: ['ants', 'month'],
  cols: [Float64Array.from(ANTS.flat()), Float64Array.from(ANTS.flatMap((g, i) => g.map(() => i)))],
  categories: { month: MONTHS },
};

// Table 8.1: 1/altitude (altitude in thousands of feet) and the Hk 1.00 frequency (%).
const INVERSE_ALTITUDE = [
  2.0, 1.25, 1.75, 1.82, 2.63, 1.08, 2.08, 1.59, 0.67, 0.57, 0.5, 0.24, 0.4, 0.5, 0.15, 0.13, 0.11,
  0.1,
];
const HK = [98, 36, 72, 67, 82, 72, 65, 1, 40, 39, 9, 19, 42, 37, 16, 4, 1, 4];
const butterflies: Dataset = {
  names: ['invAltitude', 'hk'],
  cols: [Float64Array.from(INVERSE_ALTITUDE), Float64Array.from(HK)],
};

const RESAMPLES = 20000;
/** The card's Monte Carlo p against the book's: within four standard errors of the book's 5000 values. */
function againstBook(what: string, p: number | null | undefined, book: number) {
  const se = Math.sqrt((book * (1 - book)) / 5000) + Math.sqrt((book * (1 - book)) / RESAMPLES);
  near(`${what} (Monte Carlo against the book's 5000 values)`, p ?? NaN, book, 4 * se);
}
const PERMUTATION = {
  trimmed: false,
  trim: 0.2,
  bootstrap: false,
  permutation: true,
  resamples: RESAMPLES,
};

describe('Manly & Navarro Alberto (2020), randomization tests', () => {
  it('Example 7.1: one-factor ANOVA, Levene and the randomization test of F (lizards)', async () => {
    const r = await anovaR(lizards, {
      dependent: 'ants',
      factors: ['month'],
      covariates: [],
      ssType: 'I',
      interactions: true,
      confidence: 0.95,
      seed: 1,
      resampling: PERMUTATION,
    });
    const between = r.table.find((t) => t.term === 'month')!;
    near('SS between', between.ss, 726694, 1);
    near('SS within', r.residual.ss, 2947024, 1);
    near('F', between.f, 1.64, 0.005);
    near('p', between.p, 0.211, 0.0005);
    near('Levene L', r.levene.stat, 1.51, 0.005);
    near('Levene p', r.levene.p, 0.243, 0.0005);
    // Bartlett (1937): the statistic divided by C (the book's 44.69 multiplies by it).
    near('Bartlett', r.bartlett!.stat, 36.122, 0.0005);
    const perm = (r.resampling as any).permutation;
    expect(perm.term).toBe('month');
    againstBook('randomization p of F', perm.p, 0.189);
  }, 600_000);

  it('Example 8.1: the randomization test of the regression of Hk 1.00 on 1/altitude, as a correlation', async () => {
    const r = await correlationR(butterflies, {
      vars: ['invAltitude', 'hk'],
      method: 'pearson',
      alternative: 'two.sided',
      deletion: 'pairwise',
      confidence: 0.95,
      resampling: PERMUTATION,
      seed: 1,
    });
    const pair = r.pairs[0];
    // b/SE(b) = r √(n − 2) / √(1 − r²) = 29.15 / 6.04 = 4.83 on 16 df
    const t = (pair.r * Math.sqrt(16)) / Math.sqrt(1 - pair.r ** 2);
    near('t of the slope', t, 4.83, 0.005);
    againstBook('randomization p', pair.permutation!.p, 0.0004);
  }, 600_000);
});
