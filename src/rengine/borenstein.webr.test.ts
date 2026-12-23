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

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

// Borenstein, Hedges, Higgins & Rothstein (2021), Introduction to Meta-Analysis (2nd ed.), chapter 14, "Worked examples
// (Part 1)": datasets 1–3 (Tables 14.1, 14.4, 14.7), fixed-effect and DerSimonian–Laird random-effects summaries
// (pp. 81–94). The book carries 4-decimal intermediates (e.g. V = 0.0329), so its printed results are compared to
// 1e-3. Hedges' g with the book's variance J²·V_d (metafor's vtype "LS2", eq. 4.24).
// Book slips (the printed results are right): p. 84 prints p* = 2[1 − Φ(3.4038)] = 0.0001 where the text says
// 0.0007 (it is 0.00066); p. 91 writes LL and UL as 0.3150 ∓ 1.96 × 0.0393 where M = 0.3750.
const SMD_STUDIES: [string, number, number, number, number, number, number][] = [
  ['Carroll', 94, 22, 60, 92, 20, 60],
  ['Grant', 98, 21, 65, 92, 22, 65],
  ['Peck', 98, 28, 40, 88, 26, 40],
  ['Donat', 94, 19, 200, 82, 17, 200],
  ['Stewart', 98, 21, 50, 88, 22, 45],
  ['Young', 96, 21, 85, 92, 22, 85],
];
// treated events, treated non-events, control events, control non-events
const OR_STUDIES: [number, number, number, number][] = [
  [12, 53, 16, 49],
  [8, 32, 10, 30],
  [14, 66, 19, 61],
  [25, 375, 80, 320],
  [8, 32, 11, 29],
  [16, 49, 18, 47],
];
const COR_STUDIES: [number, number][] = [
  [0.5, 40],
  [0.6, 90],
  [0.4, 25],
  [0.2, 400],
  [0.7, 60],
  [0.45, 50],
];

const frame = (names: string[], rows: number[][]): Dataset => ({
  names,
  cols: names.map((_, j) => Float64Array.from(rows, (r) => r[j])),
});

const BOOK = 1e-3;

describe('Borenstein et al. (2021), chapter 14: the worked examples of Part 1', () => {
  it('dataset 1, Hedges’ g: fixed effect 0.4143 (0.2889, 0.5397), Q 12.0033, T² 0.0373, random effects 0.3582', async () => {
    const d = frame(
      ['m1i', 'sd1i', 'n1i', 'm2i', 'sd2i', 'n2i'],
      SMD_STUDIES.map((s) => s.slice(1) as number[]),
    );
    const input: MetaInput = { ...BASE, measure: 'SMD', smdVariance: 'LS2' };
    const fe = await metaR(d, input);
    expect(fe.smdVariance).toBe('LS2');
    near('Carroll g', fe.studies[0].yi, 0.0945, 1e-4);
    near('Carroll V_g', fe.studies[0].vi, 0.0329, 1e-4);
    near('FE M', fe.pooled!.est, 0.4143, BOOK);
    near('FE SE', fe.pooled!.se!, 0.064, BOOK);
    near('FE LL', fe.pooled!.ciLow, 0.2889, BOOK);
    near('FE UL', fe.pooled!.ciHigh, 0.5397, BOOK);
    near('FE Z', fe.coefs[0].stat, 6.4739, 0.01);
    near('Q', fe.Q, 12.0033, 0.01);
    const re = await metaR(d, { ...input, method: 'DL' });
    near('T²', re.heterogeneity.tau2!, 0.0373, BOOK);
    near('RE M', re.pooled!.est, 0.3582, BOOK);
    near('RE SE', re.pooled!.se!, 0.1052, BOOK);
    near('RE LL', re.pooled!.ciLow, 0.152, BOOK);
    near('RE UL', re.pooled!.ciHigh, 0.5645, BOOK);
    near('RE Z', re.coefs[0].stat, 3.4038, 0.01);
    near('RE p (two-tailed)', re.coefs[0].p, 0.0007, 1e-4);
    // ch. 17–18, p. 130: the prediction interval with t on k − 2 = 4 df
    const pi = await metaR(d, { ...input, method: 'DL', predictionInterval: 'riley' });
    expect(pi.predictionInterval).toBe('riley');
    near('PI low (t, k − 2)', pi.pooled!.piLow, -0.2525, BOOK);
    near('PI high (t, k − 2)', pi.pooled!.piHigh, 0.969, BOOK);
    expect(re.pooled!.piHigh, 'the default interval is narrower').toBeLessThan(pi.pooled!.piHigh);
    // ch. 17, p. 121 and Figure 17.1: the interval from the parameters, M ± 1.96 T = −0.02 to 0.74 (2 decimals)
    const simple = await metaR(d, { ...input, method: 'DL', predictionInterval: 'simple' });
    expect(simple.predictionInterval).toBe('simple');
    near('PI low (z, parameters)', simple.pooled!.piLow, -0.02, 0.005);
    near('PI high (z, parameters)', simple.pooled!.piHigh, 0.74, 0.005);
    // the app's default variance (Hedges' large-sample form) moves g's variance, as the ledger says
    const ls = await metaR(d, { ...BASE, measure: 'SMD' });
    expect(ls.studies[0].vi).not.toBeCloseTo(fe.studies[0].vi, 4);
  }, 300_000);

  it('dataset 2, odds ratios: fixed effect log OR −0.7241, Q 10.5512, T² 0.1729, random effects OR 0.57 (0.3554, 0.9065)', async () => {
    const d = frame(['ai', 'bi', 'ci', 'di'], OR_STUDIES);
    const input: MetaInput = {
      ...BASE,
      measure: 'OR',
      columns: { ai: 'ai', bi: 'bi', ci: 'ci', di: 'di' },
    };
    const fe = await metaR(d, input);
    near('Saint log OR', fe.studies[0].yi, -0.366, 1e-3);
    near('Saint V', fe.studies[0].vi, 0.1851, 1e-4);
    near('FE M', fe.pooled!.est, -0.7241, BOOK);
    near('FE SE', fe.pooled!.se!, 0.1539, BOOK);
    near('FE LL', fe.pooled!.ciLow, -1.0257, BOOK);
    near('FE UL', fe.pooled!.ciHigh, -0.4226, BOOK);
    near('FE Z', fe.coefs[0].stat, -4.7068, 0.01);
    near('FE OR LL', fe.pooledBack!.ciLow, 0.3586, BOOK);
    near('FE OR UL', fe.pooledBack!.ciHigh, 0.6553, BOOK);
    near('Q', fe.Q, 10.5512, 0.01);
    const re = await metaR(d, { ...input, method: 'DL' });
    near('T²', re.heterogeneity.tau2!, 0.1729, BOOK);
    near('RE M', re.pooled!.est, -0.5663, BOOK);
    near('RE SE', re.pooled!.se!, 0.2388, BOOK);
    near('RE UL', re.pooled!.ciHigh, -0.0982, BOOK);
    near('RE OR LL', re.pooledBack!.ciLow, 0.3554, BOOK);
    near('RE OR UL', re.pooledBack!.ciHigh, 0.9065, BOOK);
    near('RE p (two-tailed)', re.coefs[0].p, 0.0177, 2e-4);
    const pi = await metaR(d, { ...input, method: 'DL', predictionInterval: 'riley' });
    near('PI low, log OR (p. 134)', pi.pooled!.piLow, -1.8977, BOOK);
    near('PI high, log OR', pi.pooled!.piHigh, 0.7651, BOOK);
  }, 300_000);

  it('dataset 3, correlations: fixed effect z 0.3750, r 0.3584 (0.2895, 0.4236), Q 36.1437, T² 0.0819, random effects r 0.4875 (0.2714, 0.6568)', async () => {
    const d = frame(['ri', 'ni'], COR_STUDIES);
    const input: MetaInput = { ...BASE, measure: 'ZCOR', columns: { ri: 'ri', ni: 'ni' } };
    const fe = await metaR(d, input);
    near('Fonda z', fe.studies[0].yi, 0.5493, 1e-4);
    near('Fonda V', fe.studies[0].vi, 0.027, 1e-4);
    near('FE M', fe.pooled!.est, 0.375, BOOK);
    near('FE SE', fe.pooled!.se!, 0.0393, BOOK);
    near('FE LL', fe.pooled!.ciLow, 0.298, BOOK);
    near('FE UL', fe.pooled!.ciHigh, 0.4521, BOOK);
    near('FE Z', fe.coefs[0].stat, 9.5396, 0.02);
    near('FE r', fe.pooledBack!.est, 0.3584, BOOK);
    near('FE r LL', fe.pooledBack!.ciLow, 0.2895, BOOK);
    near('FE r UL', fe.pooledBack!.ciHigh, 0.4236, BOOK);
    near('Q', fe.Q, 36.1437, 0.01);
    const re = await metaR(d, { ...input, method: 'DL' });
    near('T²', re.heterogeneity.tau2!, 0.0819, BOOK);
    near('RE M', re.pooled!.est, 0.5328, BOOK);
    near('RE r', re.pooledBack!.est, 0.4875, BOOK);
    near('RE r LL', re.pooledBack!.ciLow, 0.2714, BOOK);
    near('RE r UL', re.pooledBack!.ciHigh, 0.6568, BOOK);
    near('RE Z', re.coefs[0].stat, 4.1, 0.01);
    const pi = await metaR(d, { ...input, method: 'DL', predictionInterval: 'riley' });
    near('PI low, z (p. 137)', pi.pooled!.piLow, -0.3396, BOOK);
    near('PI high, z', pi.pooled!.piHigh, 1.4051, BOOK);
    near('PI low, r', pi.pooledBack!.piLow, -0.3271, BOOK);
    near('PI high, r', pi.pooledBack!.piHigh, 0.8865, BOOK);
  }, 300_000);
});
