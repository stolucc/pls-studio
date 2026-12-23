// Viechtbauer (2005), "Bias and efficiency of meta-analytic variance estimators in the random-effects model", Journal
// of Educational and Behavioral Statistics 30(3), 261–293, pp. 271–272: two sets of standardised mean differences
// from Hedges & Olkin (1985) (open versus traditional education; creativity, k = 10, and self-concept, k = 18) and τ²
// by the Hunter–Schmidt, Hedges, DerSimonian–Laird, ML and REML estimators, to the 3 decimals the paper prints. The
// paper's values as quoted in Viechtbauer's reproduction: https://www.metafor-project.org/doku.php/analyses:viechtbauer2005

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { metaR, type MetaInput, type MetaMethod } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const BASE: MetaInput = {
  measure: 'GEN',
  columns: { yi: 'yi', vi: 'vi' },
  varType: 'vi',
  method: 'REML',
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

const dataset = (yi: number[], vi: number[]): Dataset => ({
  names: ['yi', 'vi'],
  cols: [Float64Array.from(yi), Float64Array.from(vi)],
});

const EXAMPLES: [string, Dataset, Record<string, number>][] = [
  [
    'example 1 (creativity, k = 10), p. 271',
    dataset(
      [-0.581, 0.53, 0.771, 1.031, 0.553, 0.295, 0.078, 0.573, -0.176, -0.232],
      [0.023, 0.052, 0.06, 0.115, 0.095, 0.203, 0.2, 0.211, 0.051, 0.04],
    ),
    { HS: 0.228, HE: 0.148, DL: 0.277, ML: 0.197, REML: 0.223 },
  ],
  [
    'example 2 (self-concept, k = 18), p. 272',
    dataset(
      [
        0.1, -0.162, -0.09, -0.049, -0.046, -0.01, -0.431, -0.261, 0.134, 0.019, 0.175, 0.056,
        0.045, 0.103, 0.121, -0.482, 0.29, 0.342,
      ],
      [
        0.016, 0.015, 0.05, 0.05, 0.032, 0.052, 0.036, 0.024, 0.034, 0.033, 0.031, 0.034, 0.039,
        0.167, 0.134, 0.096, 0.016, 0.035,
      ],
    ),
    { HS: 0.01, HE: 0, DL: 0.013, ML: 0.013, REML: 0.016 },
  ],
];

describe.each(EXAMPLES)('Viechtbauer (2005), %s', (_, data, tau2) => {
  it('τ² by HS, HE, DL, ML and REML to 3 decimals', async () => {
    for (const [method, value] of Object.entries(tau2)) {
      const r = await metaR(data, { ...BASE, method: method as MetaMethod });
      near(`τ² ${method}`, r.heterogeneity.tau2!, value, 0.0005);
    }
  }, 300_000);
});
