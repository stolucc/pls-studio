// Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., chapter 7: measurement invariance and
// population heterogeneity of the DSM-5 major depression criteria in women and men (n = 375 each), Table 7.11
// (Mplus 7.11), on the guided invariance card. The book prints each group's correlations, standard deviations and
// means (Table 7.12, Table 7.14); the data here are built so that their sample moments (divisor N − 1) are exactly
// those. One factor of the nine criteria with M1 and M2's residuals correlated. Brown's χ² are (N − 1)·F, the Wishart
// likelihood (LISREL's and EQS's convention): the card's option. The single groups' χ² come from his raw data and the
// printed three-decimal correlations reproduce them to about 0.06; the nested models to about 0.07.
//   WEBR_TESTS=1 npx vitest run src/rengine/brownInvariance.webr.test.ts

import { afterAll, beforeAll, expect, it } from 'vitest';
import { cholesky, matMul, transpose, invert, type Mat } from '../engine/linalg';
import type { Dataset } from '../engine/types';
import { cite, near } from '../validation/record';
import { guidedInvarianceR, type GuidedInvarianceInput } from './invariance';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const lower = (v: number[]): Mat => {
  const m: Mat = Array.from({ length: 9 }, () => Array(9).fill(0));
  let k = 0;
  for (let i = 0; i < 9; i++)
    for (let j = 0; j <= i; j++) {
      m[i][j] = v[k];
      m[j][i] = v[k++];
    }
  return m;
};
// prettier-ignore
const FEMALE = {
  r: [1, .616, 1, .315, .313, 1, .349, .332, .261, 1, .314, .25, .27, .327, 1, .418, .416, .298, .328, .317, 1, .322, .313, .096, .117, .13, .14, 1, .409, .415, .189, .314, .303, .281, .233, 1, .318, .222, .051, .115, .14, .15, .217, .222, 1],
  sd: [1.717, 2.015, 2.096, 2.212, 2.132, 2.005, 2.062, 2.156, 1.791],
  m: [4.184, 3.725, 1.952, 3.589, 2.256, 3.955, 3.869, 3.595, 1.205],
};
// prettier-ignore
const MALE = {
  r: [1, .689, 1, .204, .218, 1, .335, .284, .315, 1, .274, .32, .153, .265, 1, .333, .333, .221, .364, .268, 1, .258, .211, .114, .139, .185, .132, 1, .319, .346, .176, .207, .231, .279, .146, 1, .316, .269, .111, .14, .117, .131, .263, .163, 1],
  sd: [1.598, 2.018, 2.094, 2.232, 2.108, 2.113, 2.286, 2.174, 1.788],
  m: [4.171, 3.685, 1.739, 3.357, 2.235, 3.661, 3.421, 3.517, 1.259],
};
const N = 375;

/** n cases whose mean and covariance (divisor n − 1) are exactly m and S. */
function exact(m: number[], S: Mat, seed: number): number[][] {
  let s = seed;
  const unif = () => ((s = (s * 1103515245 + 12345) % 2147483648) + 0.5) / 2147483648;
  const z = Array.from({ length: N }, () =>
    m.map(() => Math.sqrt(-2 * Math.log(unif())) * Math.cos(2 * Math.PI * unif())),
  );
  const p = m.length;
  const mean = m.map((_, j) => z.reduce((a, r) => a + r[j], 0) / N);
  const c = z.map((r) => r.map((v, j) => v - mean[j]));
  const S0: Mat = Array.from({ length: p }, (_, i) =>
    Array.from({ length: p }, (_, j) => c.reduce((a, r) => a + r[i] * r[j], 0) / (N - 1)),
  );
  // x = c L0⁻ᵀ Lᵀ + m: whitened by the sample's Cholesky factor, coloured by the target's
  const A = matMul(transpose(invert(cholesky(S0)!)), transpose(cholesky(S)!));
  return matMul(c, A).map((r) => r.map((v, j) => v + m[j]));
}
const cov = (g: typeof FEMALE): Mat =>
  lower(g.r).map((row, i) => row.map((v, j) => v * g.sd[i] * g.sd[j]));
const rows = [...exact(FEMALE.m, cov(FEMALE), 7), ...exact(MALE.m, cov(MALE), 11)];
const ITEMS = Array.from({ length: 9 }, (_, i) => `M${i + 1}`);
const data: Dataset = {
  names: [...ITEMS, 'sex'],
  cols: [
    ...ITEMS.map((_, j) => Float64Array.from(rows, (r) => r[j])),
    Float64Array.from(rows, (_, i) => (i < N ? 1 : 2)),
  ],
  categories: { sex: ['female', 'male'] },
};
const input: GuidedInvarianceInput = {
  factors: [{ name: 'DEPRESS', indicators: ITEMS }],
  group: 'sex',
  ordered: [],
  estimator: 'ML',
  missing: 'casewise',
  parameterization: 'delta',
  strict: true,
  free: [],
  residualCovariances: [['M1', 'M2']],
  likelihood: 'wishart',
  heterogeneity: true,
};

it('Brown (2015), Table 7.11: measurement invariance and population heterogeneity of MDD in women and men', async () => {
  cite({
    label:
      'Brown, T. A. (2015). Confirmatory Factor Analysis for Applied Research (2nd ed.), Guilford, chapter 7, Tables 7.11–7.15 (DSM-5 major depression in women and men)',
    url: 'https://www.guilford.com/books/Confirmatory-Factor-Analysis-for-Applied-Research/Timothy-Brown/9781462515363',
  });
  const r = await guidedInvarianceR(data, input);
  expect(r.wishart).toBe(true);
  expect(r.n).toEqual([375, 375]);
  // [step, χ², df, Δχ², Δdf, RMSEA, CI low, CI high, CFit, CFI, TLI]
  const table: [
    string,
    number,
    number,
    number | null,
    number | null,
    number,
    number,
    number,
    number,
    number,
    number,
  ][] = [
    ['configural', 98.91, 52, null, null, 0.049, 0.034, 0.064, 0.52, 0.96, 0.95],
    ['metric', 102.84, 60, 3.93, 8, 0.044, 0.029, 0.058, 0.76, 0.97, 0.96],
    // (the book prints RMSEA .046 for the intercepts with the interval .029–.056; .043 is the value inside it)
    ['scalar', 115.31, 68, 12.47, 8, 0.043, 0.029, 0.056, 0.79, 0.96, 0.96],
    ['strict', 125.02, 77, 9.71, 9, 0.041, 0.027, 0.053, 0.88, 0.96, 0.96],
  ];
  for (const [step, x2, df, d, ddf, rmsea, lo, hi, cfit, cfi, tli] of table) {
    const s = r.steps.find((x) => x.step === step)!;
    near(`${step}: χ²`, s.chisq!, x2, 0.07);
    expect(s.df, step).toBe(df);
    if (d !== null) {
      near(`${step}: Δχ²`, s.chisqDiff!, d, 0.07);
      expect(s.dfDiff, step).toBe(ddf);
    }
    near(`${step}: RMSEA`, s.rmsea!, rmsea, 0.0006);
    near(`${step}: RMSEA 90% low`, s.rmseaLow!, lo, 0.0006);
    near(`${step}: RMSEA 90% high`, s.rmseaHigh!, hi, step === 'strict' ? 0.0011 : 0.0006);
    near(`${step}: CFit`, s.rmseaP!, cfit, 0.006);
    near(`${step}: CFI`, s.cfi!, cfi, 0.006);
    near(`${step}: TLI`, s.tli!, tli, 0.006);
  }
  const h = r.heterogeneity!;
  const het: [number, number, number, number][] = [
    [116.44, 69, 1.13, 1],
    [118.35, 70, 1.91, 1],
  ];
  h.forEach((x, i) => {
    near(`${x.step}: χ²`, x.chisq!, het[i][0], 0.07);
    expect(x.df).toBe(het[i][1]);
    near(`${x.step}: Δχ²`, x.chisqDiff!, het[i][2], 0.03);
    expect(x.dfDiff).toBe(het[i][3]);
    near(`${x.step}: RMSEA`, x.rmsea!, 0.043, 0.0006);
    near(`${x.step}: CFit`, x.rmseaP!, 0.8, 0.006);
  });
  expect(h.map((x) => x.step)).toEqual(['variances', 'means']);
}, 900_000);

it('each Brown option reaches R alone: N − 1 scales χ², the residual covariance adds a parameter per group, heterogeneity adds its tests', async () => {
  const full = await guidedInvarianceR(data, input);
  const chi = (r: typeof full) => r.steps.map((s) => s.chisq!);
  const df = (r: typeof full) => r.steps.map((s) => s.df!);
  // Wishart off: lavaan's N-based χ² is about the Wishart one times N / (N − 1) (n = 375 per group); not exactly,
  // because the Wishart fit also uses the unbiased covariances, which moves the estimates a little
  const n = await guidedInvarianceR(data, { ...input, likelihood: undefined });
  expect(n.wishart).toBeFalsy();
  chi(n).forEach((x, i) => {
    const want = (chi(full)[i] * 375) / 374;
    expect(Math.abs(x - want) / want).toBeLessThan(1e-3);
    expect(x).not.toBe(chi(full)[i]);
  });
  expect(df(n)).toEqual(df(full));
  // the residual covariance dropped: one more df per group in every step
  const nr = await guidedInvarianceR(data, { ...input, residualCovariances: undefined });
  expect(df(nr)).toEqual(df(full).map((d) => d + 2));
  // heterogeneity off: no tests of variances and means
  const nh = await guidedInvarianceR(data, { ...input, heterogeneity: undefined });
  expect(nh.heterogeneity).toBeUndefined();
  expect(chi(nh)).toEqual(chi(full));
}, 900_000);
