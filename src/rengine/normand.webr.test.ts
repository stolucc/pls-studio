// Normand (1999), "Meta-analysis: formulating, evaluating, combining, and reporting", Statistics in Medicine 18(3),
// 321–359: the lidocaine trials of Hine et al. (1989), Table I (deaths and patients per arm), pooled as risk
// differences. Table VII reports the pooled difference 2.94 percentage points (95% CI 0.4 to 5.5); τ² is 0 by REML and
// DL, so the random-effects models give the same. The app pools proportions, so the book's percentages are divided by
// 100. The book's values as quoted in Viechtbauer's reproduction:
// https://www.metafor-project.org/doku.php/analyses:normand1999

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// Table I: patients and deaths, lidocaine and control
const TABLE: [number, number, number, number][] = [
  [39, 2, 43, 1],
  [44, 4, 44, 4],
  [107, 6, 110, 4],
  [103, 7, 100, 5],
  [110, 7, 106, 3],
  [154, 11, 146, 4],
];

const data: Dataset = {
  names: ['ai', 'bi', 'ci', 'di'],
  cols: [
    Float64Array.from(TABLE, (r) => r[1]),
    Float64Array.from(TABLE, (r) => r[0] - r[1]),
    Float64Array.from(TABLE, (r) => r[3]),
    Float64Array.from(TABLE, (r) => r[2] - r[3]),
  ],
};

const BASE: MetaInput = {
  measure: 'RD',
  columns: { ai: 'ai', bi: 'bi', ci: 'ci', di: 'di' },
  varType: 'vi',
  method: 'FE',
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

describe('Normand (1999), Table VII: lidocaine and mortality, risk differences', () => {
  it.each(['FE', 'REML', 'DL'] as const)(
    '%s: 2.94 percentage points, 95% CI 0.4 to 5.5',
    async (method) => {
      const r = await metaR(data, { ...BASE, method });
      const c = r.coefs[0];
      // (in percentage points: 2.94 to two decimals, the interval to one)
      near('risk difference', c.est * 100, 2.94, 0.005);
      near('CI lower', c.ciLow * 100, 0.4, 0.05);
      near('CI upper', c.ciHigh * 100, 5.5, 0.05);
      if (method !== 'FE') near('τ²', r.heterogeneity.tau2!, 0, 1e-8);
    },
    300_000,
  );
});
