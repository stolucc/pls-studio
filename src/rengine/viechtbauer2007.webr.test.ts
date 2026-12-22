// Viechtbauer (2007), "Accounting for heterogeneity via random-effects models and moderator analyses in
// meta-analysis", Zeitschrift für Psychologie 215(2), 104–121: 17 trials of St John's wort (Table 1: improved and
// patients per arm, weekly dosage, baseline HRSD, weeks of treatment) as log risk ratios, and Table 2 (p. 113): the
// DerSimonian–Laird meta-regression on total dosage (centred at 34 g), baseline HRSD (centred at 20) and their product.
// Compared to 3 decimals. The paper's values as quoted in Viechtbauer's reproduction:
// https://www.metafor-project.org/doku.php/analyses:viechtbauer2007b

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near, same } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// Table 1: improved / patients (extract), improved / patients (placebo), weekly dosage (g), baseline HRSD, weeks
const TABLE: [number, number, number, number, number, number, number][] = [
  [20, 25, 11, 25, 2.66, 19.5, 8],
  [14, 20, 9, 20, 6.3, 12.5, 4],
  [4, 25, 2, 25, 6.3, 22.7, 4],
  [20, 32, 6, 33, 6.3, 16.5, 6],
  [28, 50, 13, 55, 6.3, 15.8, 4],
  [34, 48, 25, 49, 1.68, 23.6, 6],
  [35, 53, 12, 54, 6.3, 20.7, 4],
  [24, 49, 16, 49, 6.3, 21.1, 6],
  [45, 80, 12, 79, 3.5, 19.4, 6],
  [67, 106, 22, 47, 7.35, 22.7, 6],
  [34, 60, 17, 59, 6.3, 16.7, 6],
  [46, 70, 34, 70, 3.5, 20.9, 6],
  [55, 123, 57, 124, 6.3, 21.5, 6],
  [23, 37, 15, 35, 6.3, 19.9, 6],
  [26, 98, 19, 102, 7.35, 22.5, 8],
  [46, 113, 56, 116, 8.4, 22.9, 8],
  [98, 186, 80, 189, 6.3, 21.9, 6],
];

const dosage = TABLE.map((r) => r[4] * r[6] - 34);
const baseline = TABLE.map((r) => r[5] - 20);
const data: Dataset = {
  names: ['ai', 'bi', 'ci', 'di', 'dosage', 'baseline', 'product'],
  cols: [
    Float64Array.from(TABLE, (r) => r[0]),
    Float64Array.from(TABLE, (r) => r[1] - r[0]),
    Float64Array.from(TABLE, (r) => r[2]),
    Float64Array.from(TABLE, (r) => r[3] - r[2]),
    Float64Array.from(dosage),
    Float64Array.from(baseline),
    Float64Array.from(dosage, (d, i) => d * baseline[i]),
  ],
};

const BASE: MetaInput = {
  measure: 'RR',
  columns: { ai: 'ai', bi: 'bi', ci: 'ci', di: 'di' },
  varType: 'vi',
  method: 'DL',
  knha: false,
  tTest: false,
  transf: 'none',
  moderators: ['dosage', 'baseline', 'product'],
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

describe('Viechtbauer (2007), Table 2: St John’s wort, log risk ratios', () => {
  it('the DL meta-regression on dosage, baseline HRSD and their product', async () => {
    const r = await metaR(data, BASE);
    same('k', r.k, 17);
    const est: [string, number, number][] = [
      ['intercept', 0.4763, 0.0876],
      ['dosage', -0.0058, 0.01],
      ['baseline', -0.0672, 0.0352],
      ['dosage × baseline', -0.0016, 0.0034],
    ];
    est.forEach(([name, b, se], i) => {
      near(name, r.coefs[i].est, b, 0.0005);
      near(`SE ${name}`, r.coefs[i].se, se, 0.0005);
    });
    near('residual τ²', r.heterogeneity.tau2!, 0.0475, 0.0005);
    near('Q_E', r.Q, 27.9903, 0.0005);
    same('Q_E df', r.Qdf, 13);
    near('Q_M', r.QM!, 10.128, 0.0005);
  }, 300_000);
});
