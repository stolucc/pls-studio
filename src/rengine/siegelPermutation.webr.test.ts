// The exact (randomization) permutation tests of the t-test card against Siegel's printed examples, a published
// check of its own (features.ts); robust.webr.test.ts checks the Monte Carlo tests against coin. Run with
// WEBR_TESTS=1.
//
// Siegel (1956), Nonparametric Statistics for the Behavioral Sciences, chapters 5 and 6: the randomization (exact
// permutation) tests. Matched pairs: the differences +19, +27, −1, +6, +7, +13, −4, +3 (sum 70) among the 2^8 = 256
// sign patterns, two-sided p = 12/256 = .047 (6 patterns at least as extreme in each tail). Two independent samples
// (Pitman 1937): A = 0, 11, 12, 20 and B = 16, 19, 22, 24, 29, one-sided (A smaller) p = 3/126 = .024 among the
// 126 ways to choose A. The card enumerates the arrangements; the Monte Carlo test follows the same alternative.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import type { ResamplingOptions } from './resampling';
import { ttestR, type TTestInput } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const RESAMPLES = 2000;
const close = (what: string, a: number | null | undefined, b: number) =>
  near(what, a ?? NaN, b, 1e-6 * Math.max(1, Math.abs(b)));
function monteCarlo(what: string, p: number, exact: number, resamples: number) {
  const se = Math.sqrt((exact * (1 - exact)) / resamples);
  near(`${what} (Monte Carlo against exact)`, p, exact, 4 * se);
}
const ALL: ResamplingOptions = {
  trimmed: true,
  trim: 0.2,
  bootstrap: true,
  permutation: true,
  resamples: RESAMPLES,
};
const T: Omit<TTestInput, 'type' | 'vars'> = {
  pairs: [],
  group: '',
  testValue: 0,
  student: true,
  welch: false,
  rank: false,
  alternative: 'two.sided',
  confidence: 0.95,
  resampling: ALL,
  seed: 1234,
};

describe('Siegel (1956): exact randomization tests', () => {
  const EXACT: ResamplingOptions = { ...ALL, trimmed: false, bootstrap: false, exact: true };
  const pitman: Dataset = {
    names: ['score', 'group'],
    cols: [
      Float64Array.from([0, 11, 12, 20, 16, 19, 22, 24, 29]),
      Float64Array.from([1, 1, 1, 1, 2, 2, 2, 2, 2]),
    ],
    categories: { group: ['A', 'B'] },
  };
  const d = [19, 27, -1, 6, 7, 13, -4, 3];
  const twins: Dataset = {
    names: ['school', 'home'],
    cols: [Float64Array.from(d.map((x) => x + 50)), Float64Array.from(d.map(() => 50))],
  };
  it('two independent samples: p = 3/126 one-sided, 5/126 two-sided, as coin’s exact test', async () => {
    const run = (alternative: TTestInput['alternative']) =>
      ttestR(pitman, {
        ...T,
        type: 'independent',
        vars: ['score'],
        group: 'group',
        alternative,
        resampling: EXACT,
      });
    const less = await run('less');
    expect(less.resampling!.exact).toBe(true);
    expect(less.rows[0].resampling!.permutation!.arrangements).toBe(126);
    close('one-sided p', less.rows[0].resampling!.permutation!.p, 3 / 126);
    expect(Math.round(less.rows[0].resampling!.permutation!.p * 1000) / 1000).toBe(0.024);
    // coin::oneway_test(distribution = "exact"): z = −1.966209, two-sided p = 0.03968254
    close('z', less.rows[0].resampling!.permutation!.z, -1.966209);
    const two = await run('two.sided');
    close('two-sided p', two.rows[0].resampling!.permutation!.p, 5 / 126);
    const greater = await run('greater');
    close('greater p', greater.rows[0].resampling!.permutation!.p, 124 / 126);
  }, 600_000);
  it('matched pairs: p = 12/256 two-sided and 6/256 one-sided; one sample against a test value the same', async () => {
    const paired = (alternative: TTestInput['alternative']) =>
      ttestR(twins, {
        ...T,
        type: 'paired',
        vars: [],
        pairs: [['school', 'home']],
        alternative,
        resampling: EXACT,
      });
    const two = await paired('two.sided');
    expect(two.rows[0].resampling!.permutation!.arrangements).toBe(256);
    close('two-sided p', two.rows[0].resampling!.permutation!.p, 12 / 256);
    expect(Math.round(two.rows[0].resampling!.permutation!.p * 1000) / 1000).toBe(0.047);
    close('z', two.rows[0].resampling!.permutation!.z, 1.891201);
    close('greater p', (await paired('greater')).rows[0].resampling!.permutation!.p, 6 / 256);
    const one = await ttestR(
      { names: ['d'], cols: [Float64Array.from(d.map((x) => x + 5))] },
      { ...T, type: 'one', vars: ['d'], testValue: 5, alternative: 'two.sided', resampling: EXACT },
    );
    close('one sample p', one.rows[0].resampling!.permutation!.p, 12 / 256);
  }, 600_000);
  it('the Monte Carlo test follows a one-sided alternative', async () => {
    const r = await ttestR(pitman, {
      ...T,
      type: 'independent',
      vars: ['score'],
      group: 'group',
      alternative: 'less',
      resampling: { ...EXACT, exact: false },
    });
    expect(r.resampling!.exact).toBe(false);
    monteCarlo('one-sided permutation p', r.rows[0].resampling!.permutation!.p, 3 / 126, RESAMPLES);
  }, 600_000);
  it('refuses an exact test too large to enumerate, with the reason', async () => {
    const big: Dataset = {
      names: ['a', 'b'],
      cols: [
        Float64Array.from({ length: 21 }, (_, i) => i * 1.5 + 1),
        Float64Array.from({ length: 21 }, (_, i) => i),
      ],
    };
    const r = await ttestR(big, {
      ...T,
      type: 'paired',
      vars: [],
      pairs: [['a', 'b']],
      resampling: EXACT,
    });
    expect(r.rows[0].error).toMatch(/at most 20 differences/);
  }, 600_000);
});
