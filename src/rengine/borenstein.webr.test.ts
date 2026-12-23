// Borenstein, Hedges, Higgins & Rothstein (2009), Introduction to Meta-Analysis, chapter 4 ("Effect sizes based on
// means"): the textbook formulas for two independent groups, computed here by hand and compared with the app's
// per-study effect sizes (as set out, in the book's notation, in Wilson's lecture notes):
// - the raw mean difference D = X̄1 − X̄2 with V_D = S1²/n1 + S2²/n2 (the version without equal variances);
// - the standardised mean difference d = (X̄1 − X̄2)/S_within, S_within² = ((n1 − 1)S1² + (n2 − 1)S2²)/(n1 + n2 − 2),
//   and Hedges’ g = J·d with J = 1 − 3/(4df − 1), df = n1 + n2 − 2. (The app's J is the exact gamma-function factor;
//   it equals the book's approximation to 1e-5 at these sample sizes.)
// The variance of g is not compared: the app uses Hedges' (1982) large-sample variance, 1/n1 + 1/n2 + g²/(2(n1 + n2)),
// the book J²·V_d (see the alternatives in the ledger).
// https://wmich.edu/sites/default/files/attachments/u58/2015/Lecture_3.pdf

import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { near } from '../validation/record';
import { metaR, type MetaInput } from './meta';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// mean, SD, n of group 1, then of group 2
const STUDIES: [number, number, number, number, number, number][] = [
  [103, 5.5, 50, 100, 4.5, 50],
  [52, 10, 40, 47, 12, 45],
  [21.5, 3.2, 120, 20.1, 3.9, 115],
];

const data: Dataset = {
  names: ['m1i', 'sd1i', 'n1i', 'm2i', 'sd2i', 'n2i'],
  cols: [0, 1, 2, 3, 4, 5].map((j) => Float64Array.from(STUDIES, (s) => s[j])),
};

const BASE: MetaInput = {
  measure: 'MD',
  columns: { m1i: 'm1i', sd1i: 'sd1i', n1i: 'n1i', m2i: 'm2i', sd2i: 'sd2i', n2i: 'n2i' },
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

describe('Borenstein et al. (2009), chapter 4: effect sizes based on means', () => {
  it('raw mean differences D and their variances S1²/n1 + S2²/n2', async () => {
    const r = await metaR(data, BASE);
    STUDIES.forEach(([m1, s1, n1, m2, s2, n2], i) => {
      near(`D, study ${i + 1}`, r.studies[i].yi, m1 - m2, 1e-10);
      near(`V_D, study ${i + 1}`, r.studies[i].vi, s1 ** 2 / n1 + s2 ** 2 / n2, 1e-10);
    });
  }, 300_000);

  it('standardised mean differences: Hedges’ g = J·d', async () => {
    const r = await metaR(data, { ...BASE, measure: 'SMD' });
    STUDIES.forEach(([m1, s1, n1, m2, s2, n2], i) => {
      const df = n1 + n2 - 2;
      const within = Math.sqrt(((n1 - 1) * s1 ** 2 + (n2 - 1) * s2 ** 2) / df);
      const g = (1 - 3 / (4 * df - 1)) * ((m1 - m2) / within);
      near(`g, study ${i + 1}`, r.studies[i].yi, g, 1e-5);
    });
  }, 300_000);
});
