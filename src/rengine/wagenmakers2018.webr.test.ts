// Wagenmakers et al. (2018), "Bayesian inference for psychology. Part II: Example applications with JASP",
// Psychonomic Bulletin & Review 25, 58–76: the five worked examples through the app's Bayesian cards, against the
// values the paper prints and the result tables of the authors' .jasp files on OSF (https://osf.io/m6bi8/).
// - Example 1, presidents' height and popular vote: Pearson correlation, stretched beta prior of width 1 (JASP's κ = 1,
//   BayesFactor's rscale = 1): BF10 6.332. The paper's posterior of ρ, median 0.373 [0.110, 0.601], is JASP 2017's
//   approximation: the exact posterior (the likelihood of ρ, Jeffreys's hypergeometric form, times the uniform prior,
//   integrated numerically) has median 0.3751 [0.1034, 0.5946], which BayesFactor's draws and so the card give.
// - Example 2, kitchen rolls: independent-samples t test, Cauchy prior r = √2/2: BF01 3.710; one-sided (the
//   preregistered clockwise > counterclockwise; the data go the other way), BF0+ 7.73 at r = √2/2, 10.75 at r = 1, 15.04 at r = √2 (robustness, p. 64).
// - Example 3, pain thresholds by hair colour: one-way ANOVA, BF10 11.969.
// - Example 4, singers' height by gender and pitch (2 × 4): Gender 3.807e+37; the interaction against the main effects
//   BF10 0.108 (p. 66; 9.24 from the model table). Estimated by Monte Carlo.
// - Example 5, hostility towards arthropods by disgustingness × frighteningness (2 × 2 within): Disgust 20.458,
//   Fright 6.408e+7, both 3.240e+9, with the interaction 1.245e+9, against subjects only. Monte Carlo.
// Monte Carlo Bayes factors (examples 4 and 5) are compared on the log scale within 0.1 (about 10%): the paper's own
// two estimates of the singers' interaction differ by 0.2% and JASP 2017 sampled fewer iterations; BayesFactor's
// estimates over seeds spread by 2–4% at 10⁵ iterations.
// Paper slip: p. 64 gives BF0+ for r = √2/2 as 7.74 in one paragraph and 7.73 in the next (the integral is 7.750).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { banovaR, bcorrelationR, brmanovaR, bttestR, type BTTestInput } from './tests';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const DIR = join(__dirname, '..', 'engine', '__fixtures__', 'jasp2018');
const csv = (f: string): Dataset => parseCsv(readFileSync(join(DIR, f), 'utf8')).dataset;

const PAPER = {
  label:
    'Wagenmakers, E.-J., Love, J., Marsman, M., Jamil, T., Ly, A., et al. (2018). Bayesian inference for psychology. Part II: Example applications with JASP. Psychonomic Bulletin & Review, 25, 58–76 (examples 1–5; result tables of the authors’ .jasp files, https://osf.io/m6bi8/)',
  url: 'https://doi.org/10.3758/s13423-017-1323-7',
};

/** Two groups of the given sizes with exactly the given means and standard deviations. */
function twoGroups(groups: [label: string, n: number, mean: number, sd: number][]): Dataset {
  const y: number[] = [];
  const g: number[] = [];
  groups.forEach(([, n, mean, sd], k) => {
    const raw = Array.from({ length: n }, (_, i) => i - (n - 1) / 2);
    const s = Math.sqrt(raw.reduce((a, x) => a + x * x, 0) / (n - 1));
    for (const x of raw) {
      y.push(mean + (sd * x) / s);
      g.push(k + 1);
    }
  });
  return {
    names: ['mean_NEO', 'Rotation'],
    cols: [Float64Array.from(y), Float64Array.from(g)],
    categories: { Rotation: groups.map(([label]) => label) },
  };
}

/** Monte Carlo Bayes factors: within 0.1 on the log scale. */
const nearLog = (what: string, got: number, want: number) =>
  near(`${what} (log)`, Math.log(got), Math.log(want), 0.1, { monteCarlo: true });

describe('Wagenmakers et al. (2018), JASP Part II: the five worked examples', () => {
  it('example 1, presidents: Bayesian Pearson correlation, BF10 6.332, ρ 0.373 [0.110, 0.601]', async () => {
    cite(PAPER);
    const r = await bcorrelationR(csv('presidents.csv'), {
      vars: ['height_ratio', 'popular_vote'],
      alternative: 'two.sided',
      priorWidth: 1,
      seed: 2018,
      iterations: 20000,
      confidence: 0.95,
    });
    const p = r.pairs[0];
    expect(p.n).toBe(46);
    near('r', p.r, 0.393, 5e-4);
    near('BF10', p.bf10, 6.332, 5e-4);
    // the exact posterior (see above); the card summarises BayesFactor's draws
    near('posterior median of ρ', p.rho!.median, 0.3751, 0.004, { monteCarlo: true });
    near('95% interval, lower', p.rho!.low, 0.1034, 0.006, { monteCarlo: true });
    near('95% interval, upper', p.rho!.high, 0.5946, 0.006, { monteCarlo: true });
    // ... and JASP 2017's approximation is visibly different at the upper limit
    expect(Math.abs(p.rho!.high - 0.601)).toBeGreaterThan(0.004);
  }, 600_000);

  it('example 2, kitchen rolls: Bayesian t test, BF01 3.710; one-sided BF0+ 7.73, 10.75 and 15.04', async () => {
    cite(PAPER);
    // (the .jasp file's descriptives: clockwise 48, 0.641 (0.496); counterclockwise 54, 0.713 (0.473), here to full
    // precision from the data)
    const data = twoGroups([
      ['counter', 54, 0.712962962962963, 0.472977],
      ['clock', 48, 0.640625, 0.4958921],
    ]);
    const base: BTTestInput = {
      type: 'independent',
      vars: ['mean_NEO'],
      pairs: [],
      group: 'Rotation',
      testValue: 0,
      alternative: 'two.sided',
      priorWidth: Math.SQRT1_2,
      seed: 2018,
      iterations: 20000,
      confidence: 0.95,
    };
    const two = await bttestR(data, base);
    expect(two.groups).toEqual(['counter', 'clock']);
    near('BF01', 1 / two.rows[0].bf10, 3.71, 5e-4);
    for (const [r, want, tol] of [
      [Math.SQRT1_2, 7.73, 0.025],
      [1, 10.75, 0.01],
      [Math.SQRT2, 15.04, 0.03],
    ] as const) {
      // H+ (preregistered): clockwise rotation raises openness, clock > counter, i.e. counter − clock < 0
      const one = await bttestR(data, { ...base, alternative: 'less', priorWidth: r });
      near(`BF0+ at r = ${r.toFixed(3)}`, 1 / one.rows[0].bf10, want, tol);
    }
  }, 600_000);

  it('example 3, pain thresholds: Bayesian one-way ANOVA, BF10 11.969', async () => {
    cite(PAPER);
    const r = await banovaR(csv('pain.csv'), {
      dependent: 'pain',
      factors: ['hair'],
      covariates: [],
      interactions: false,
      priorFixed: 0.5,
      priorCovariates: Math.SQRT2 / 4,
      seed: 2018,
      iterations: 10000,
    });
    expect(r.n).toBe(19);
    near('BF10 hair colour', r.models[1].bf10, 11.969, 5e-4);
    near('P(M|data)', r.models[1].posterior, 0.923, 5e-4);
  }, 600_000);

  it('example 4, singers: Bayesian 2 × 4 ANOVA, Gender 3.807e+37, interaction against main effects 0.108', async () => {
    cite(PAPER);
    const r = await banovaR(csv('singers.csv'), {
      dependent: 'height',
      factors: ['gender', 'pitch'],
      covariates: [],
      interactions: true,
      priorFixed: 0.5,
      priorCovariates: Math.SQRT2 / 4,
      seed: 2018,
      iterations: 100000,
    });
    expect(r.n).toBe(235);
    const bf = (m: string) => r.models.find((x) => x.model === m)!.bf10;
    // (one factor: a closed-form integral)
    near('Gender', bf('gender') / 3.807e37, 1, 5e-4);
    nearLog('Gender + Pitch', bf('gender + pitch'), 8.192e39);
    nearLog('with the interaction', bf('gender + pitch + gender × pitch'), 8.864e38);
    nearLog(
      'interaction against the main effects',
      bf('gender + pitch + gender × pitch') / bf('gender + pitch'),
      0.108,
    );
  }, 1_200_000);

  it('example 5, arthropods: Bayesian 2 × 2 repeated-measures ANOVA against subjects only', async () => {
    cite(PAPER);
    const r = await brmanovaR(csv('bugs.csv'), {
      levels: [],
      factorName: '',
      between: '',
      factors: [
        { name: 'Disgust', levels: ['Lo', 'Hi'] },
        { name: 'Fright', levels: ['Lo', 'Hi'] },
      ],
      cells: ['LoD_LoF', 'LoD_HiF', 'HiD_LoF', 'HiD_HiF'],
      priorFixed: 0.5,
      priorRandom: 1,
      seed: 2018,
      iterations: 100000,
    });
    // (five of the 93 participants miss a rating and are left out, as in JASP)
    expect(r.n).toBe(88);
    const bf = (m: string) => r.models.find((x) => x.model === m)!.bf10;
    nearLog('Disgust', bf('Disgust'), 20.458);
    nearLog('Fright', bf('Fright'), 6.408e7);
    nearLog('Disgust + Fright', bf('Disgust + Fright'), 3.24e9);
    nearLog('with the interaction', bf('Disgust + Fright + Disgust × Fright'), 1.245e9);
  }, 1_200_000);
});
