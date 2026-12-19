// Thompson & Green (2013), "Evaluating between-group differences in latent variable means", in Hancock & Mueller
// (eds.), Structural Equation Modeling: A Second Course (2nd ed.), ch. 5: Table 5.1 (dataset 1, day-care and
// home-care groups, N = 200 each: covariance matrices and means of six measures), a two-factor CFA (F1: V1–V3,
// F2: V4–V6) fitted in each group (lavaan and the built-in engine), then as multiple-group models (lavaan): configural, strong invariance (equal loadings
// and intercepts), and strong invariance with one factor mean equal across groups. The chapter prints χ² to two
// decimals (pp. 173 and 176–177); EQS, Mplus and LISREL ML with N (Appendix A).

import { afterAll, beforeAll, describe, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import type { Dataset, ModelSpec } from '../engine/types';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const full = (lower: number[]): number[][] => {
  const S = Array.from({ length: 6 }, () => Array<number>(6).fill(0));
  let k = 0;
  for (let i = 0; i < 6; i++)
    for (let j = 0; j <= i; j++) {
      S[i][j] = lower[k];
      S[j][i] = lower[k];
      k++;
    }
  return S;
};
// Table 5.1, dataset 1
const S1 = full([
  138.0, 45.58, 80.49, 35.19, 23.56, 56.34, 45.13, 32.0, 16.64, 232.17, 35.33, 10.49, 10.56, 79.74,
  149.16, 73.34, 28.73, 33.21, 117.3, 79.9, 324.36,
]);
const S2 = full([
  127.61, 58.49, 76.81, 29.09, 19.72, 54.29, 45.84, 28.94, 31.82, 223.09, 20.33, 13.27, 5.81, 62.25,
  135.72, 50.64, 55.45, 30.15, 126.74, 62.16, 337.37,
]);
const M1 = [50.4, 79.6, 98.88, 74.06, 49.12, 120.1];
const M2 = [53.7, 81.32, 101.82, 77.69, 51.62, 123.37];
const names = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

const single = (S: number[][]): Dataset => ({ names, cols: [], moments: { S, n: 200 } });
const groups: Dataset = {
  names,
  cols: [],
  moments: {
    S: S1.map((r, i) => r.map((x, j) => (x * 199 + S2[i][j] * 199) / 398)),
    n: 400,
    groups: [
      { label: 'Day care', S: S1, n: 200, means: M1 },
      { label: 'Home care', S: S2, n: 200, means: M2 },
    ],
  },
};
const cfa: ModelSpec = {
  constructs: [
    { name: 'F1', mode: 'A', type: 'factor', indicators: ['V1', 'V2', 'V3'] },
    { name: 'F2', mode: 'A', type: 'factor', indicators: ['V4', 'V5', 'V6'] },
  ],
  paths: [],
};
const strong = (equalMean?: 'F1' | 'F2'): ModelSpec => ({
  ...cfa,
  meanStructure: true,
  multigroup: {
    column: '',
    invariance: 'scalar',
    free: equalMean ? [{ kind: 'mean', construct: equalMean === 'F1' ? 'F2' : 'F1' }] : [],
    ...(equalMean ? { structural: ['means' as const] } : {}),
  },
});

/** Two decimals, as printed. */
const printed = 0.005 + 1e-9;

describe('Thompson & Green (2013), Hancock & Mueller ch. 5: latent mean differences, dataset 1', () => {
  const CASES: [string, Dataset, ModelSpec, number, number][] = [
    ['day-care group alone', single(S1), cfa, 10.78, 8],
    ['home-care group alone', single(S2), cfa, 15.27, 8],
    [
      'configural invariance',
      groups,
      {
        ...cfa,
        meanStructure: true,
        multigroup: { column: '', invariance: 'configural', free: [] },
      },
      26.05,
      16,
    ],
    ['strong invariance (loadings and intercepts)', groups, strong(), 37.1, 24],
    ['strong invariance, F1 mean equal', groups, strong('F1'), 48.68, 25],
    ['strong invariance, F2 mean equal', groups, strong('F2'), 44.42, 25],
  ];
  // (the built-in engine fits single groups; multiple groups are lavaan's)
  for (const engine of ['lavaan', 'built-in'] as const) {
    it.each(engine === 'lavaan' ? CASES : CASES.slice(0, 2))(
      `${engine}: %s, χ² %f on %i df`,
      async (_, data, spec, chisq, df) => {
        const r =
          engine === 'lavaan'
            ? await estimateCbLavaan(data, spec, 'casewise', 'ML')
            : estimateCb(data, spec, 'casewise', 'ML');
        near('χ²', r.fit.chisq, chisq, printed);
        same('df', r.fit.df, df);
      },
      300_000,
    );
  }
});
