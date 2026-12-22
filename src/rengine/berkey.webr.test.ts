// Berkey, Hoaglin, Mosteller & Colditz (1995), "A random-effects regression model for meta-analysis", Statistics in
// Medicine 14(4), 395–411: the 13 BCG vaccine trials (Table 1) as log risk ratios with Berkey et al.'s smoothed
// sampling variances (the mean of the arms' (1 − p)/p ratios over the trials, divided by each arm's size), and
// p. 408: the empirical Bayes τ² = 0.268, μ = −0.5429, SE 0.1842; with absolute latitude centred at 33.46 degrees,
// residual τ² = 0.157 and log RR = −0.6303 − 0.0268 (x − 33.46), SEs 0.1591 and 0.0110. The paper's values as quoted in
// Viechtbauer's reproduction: https://www.metafor-project.org/doku.php/analyses:berkey1995

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// Table 1: vaccinated TB cases and non-cases, control TB cases and non-cases, absolute latitude
const BCG: [number, number, number, number, number][] = [
  [4, 119, 11, 128, 44],
  [6, 300, 29, 274, 55],
  [3, 228, 11, 209, 42],
  [62, 13536, 248, 12619, 52],
  [33, 5036, 47, 5761, 13],
  [180, 1361, 372, 1079, 44],
  [8, 2537, 10, 619, 19],
  [505, 87886, 499, 87892, 13],
  [29, 7470, 45, 7232, 27],
  [17, 1699, 65, 1600, 42],
  [186, 50448, 141, 27197, 18],
  [5, 2493, 3, 2338, 33],
  [27, 16886, 29, 17825, 33],
];

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
// (the paper's smoothed variances: mean over trials of non-cases/cases per arm, over each arm's size)
const tRatio = mean(BCG.map(([tp, tn]) => tn / tp));
const cRatio = mean(BCG.map(([, , cp, cn]) => cn / cp));
const data: Dataset = {
  names: ['yi', 'vi', 'ablat'],
  cols: [
    Float64Array.from(BCG, ([tp, tn, cp, cn]) => Math.log(tp / (tp + tn) / (cp / (cp + cn)))),
    Float64Array.from(BCG, ([tp, tn, cp, cn]) => tRatio / (tp + tn) + cRatio / (cp + cn)),
    Float64Array.from(BCG, (r) => r[4] - 33.46),
  ],
};

const BASE: MetaInput = {
  measure: 'GEN',
  columns: { yi: 'yi', vi: 'vi' },
  varType: 'vi',
  method: 'EB',
  knha: false,
  tTest: false,
  transf: 'none',
  moderators: [],
  categorical: [],
  cluster: '',
  seType: 'conditional',
  heterogeneityCi: 'QP',
  sjStart: 'crude',
  label: '',
  bias: false,
  eggerModel: 'rma',
  trimfillEstimator: 'L0',
  influence: false,
  confidence: 0.95,
};

describe('Berkey et al. (1995), BCG trials, empirical Bayes τ²', () => {
  it('the random-effects model: τ² = 0.268, μ = −0.5429, SE 0.1842', async () => {
    const r = await metaR(data, BASE);
    near('τ²', r.heterogeneity.tau2!, 0.268, 0.0005);
    near('μ', r.coefs[0].est, -0.5429, 0.00005);
    near('SE', r.coefs[0].se, 0.1842, 0.00005);
  }, 300_000);

  it('the meta-regression on absolute latitude (centred at 33.46)', async () => {
    const r = await metaR(data, { ...BASE, moderators: ['ablat'] });
    const [b0, b1] = r.coefs;
    near('residual τ²', r.heterogeneity.tau2!, 0.157, 0.0005);
    near('b0', b0.est, -0.6303, 0.00005);
    near('SE b0', b0.se, 0.1591, 0.00005);
    near('b1', b1.est, -0.0268, 0.00005);
    near('SE b1', b1.se, 0.011, 0.00005);
  }, 300_000);
});
