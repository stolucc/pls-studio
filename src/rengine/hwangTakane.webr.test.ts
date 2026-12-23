// Hwang & Takane (2014), Generalized Structured Component Analysis, sec. 2.4: the American customer satisfaction
// index (ACSI) model fitted to 774 respondents. GSCA's estimates depend on the data only through the indicators'
// correlations, which the book prints (Table 2.1, to two decimals); the test builds 774 cases with exactly those
// correlations and checks the card's GSCA (cSEM) against Tables 2.1-2.4 and the fit measures of the text.
// Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cholesky, invert, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import type { ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import { estimatePlsR } from './pls';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** Table 2.1, lower triangle (z12 × z4 printed as −.40). */
const LOWER = [
  [0.65],
  [0.43, 0.47],
  [0.53, 0.5, 0.33],
  [0.49, 0.51, 0.33, 0.84],
  [0.33, 0.39, 0.37, 0.62, 0.61],
  [0.31, 0.25, 0.22, 0.42, 0.39, 0.36],
  [0.47, 0.46, 0.33, 0.72, 0.71, 0.56, 0.53],
  [0.5, 0.48, 0.33, 0.85, 0.85, 0.6, 0.47, 0.77],
  [0.45, 0.4, 0.3, 0.75, 0.78, 0.56, 0.44, 0.71, 0.81],
  [0.51, 0.43, 0.35, 0.73, 0.77, 0.54, 0.41, 0.72, 0.78, 0.75],
  [-0.17, -0.17, -0.13, -0.4, -0.42, -0.25, -0.16, -0.34, -0.41, -0.34, -0.36],
  [0.37, 0.3, 0.22, 0.58, 0.58, 0.41, 0.32, 0.49, 0.62, 0.54, 0.61, -0.33],
  [0.31, 0.21, 0.19, 0.47, 0.45, 0.33, 0.28, 0.43, 0.51, 0.43, 0.51, -0.29, 0.76],
];
const J = 14;
const N = 774;
const names = Array.from({ length: J }, (_, i) => `z${i + 1}`);

/** N cases whose sample correlation matrix is Table 2.1 exactly: seeded normals, whitened, then coloured. */
function acsiData() {
  const R: Mat = Array.from({ length: J }, (_, i) =>
    Array.from({ length: J }, (_, j) => (i === j ? 1 : i > j ? LOWER[i - 1][j] : LOWER[j - 1][i])),
  );
  const rnd = normalRng(2014);
  const X: Mat = Array.from({ length: N }, () => Array.from({ length: J }, () => rnd()));
  const mean = names.map((_, j) => X.reduce((s, r) => s + r[j], 0) / N);
  X.forEach((r) => r.forEach((_, j) => (r[j] -= mean[j])));
  const S0: Mat = names.map((_, a) =>
    names.map((_, b) => X.reduce((s, r) => s + r[a] * r[b], 0) / (N - 1)),
  );
  const L0i = invert(cholesky(S0)!);
  const L = cholesky(R)!;
  // row x -> L (L0⁻¹ x): sample covariance L L' = R
  const Y = X.map((x) => {
    const w = L0i.map((row) => row.reduce((s, v, k) => s + v * x[k], 0));
    return L.map((row) => row.reduce((s, v, k) => s + v * w[k], 0));
  });
  return { names, cols: names.map((_, j) => Float64Array.from(Y, (r) => r[j])) };
}

const fac = (name: string, ind: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: ind,
});
const z = (...k: number[]) => k.map((i) => `z${i}`);
const P = (from: string, to: string) => ({ from, to });
const spec: ModelSpec = {
  constructs: [
    fac('CE', z(1, 2, 3)),
    fac('PQ', z(4, 5, 6)),
    fac('PV', z(7, 8)),
    fac('CS', z(9, 10, 11)),
    fac('CC', z(12)),
    fac('CL', z(13, 14)),
  ],
  paths: [
    P('CE', 'PQ'),
    P('CE', 'PV'),
    P('PQ', 'PV'),
    P('CE', 'CS'),
    P('PQ', 'CS'),
    P('PV', 'CS'),
    P('CS', 'CC'),
    P('CS', 'CL'),
    P('CC', 'CL'),
  ],
};
const options = {
  scheme: 'path' as const,
  consistent: false,
  tolerance: 1e-7,
  maxIter: 300,
  missing: 'casewise' as const,
  approach: 'GSCA' as const,
};

describe('Hwang & Takane (2014): GSCA of the ACSI model (sec. 2.4)', () => {
  beforeEach(() =>
    cite({
      label:
        'Hwang, H., & Takane, Y. (2014). Generalized Structured Component Analysis: A Component-Based Approach to Structural Equation Modeling. Chapman and Hall/CRC: sec. 2.4, the ACSI model (N = 774), Tables 2.1-2.4 and the fit measures in the text',
      url: 'https://dx.doi.org/10.1201/b17872',
    }),
  );

  // The book's correlations are rounded to two decimals, so the estimates can differ from the printed ones by a
  // little more than the printed rounding: 0.015 on two-decimal values.
  const tol = 0.015;

  it('weights and loadings (Table 2.2), paths (Table 2.4), R² (Table 2.3) and the fit measures', async () => {
    const r = await estimatePlsR(acsiData(), spec, options, 'cSEM');
    const at = (ind: string) => r.indicators.findIndex((i) => i.name === ind);
    const W = [0.43, 0.44, 0.34, 0.42, 0.42, 0.27, 0.4, 0.73, 0.47, 0.27, 0.34, 1, 0.61, 0.45];
    const Lo = [0.86, 0.88, 0.73, 0.94, 0.94, 0.79, 0.79, 0.94, 0.95, 0.91, 0.91, 1, 0.96, 0.92];
    names.forEach((n, i) => {
      near(`weight ${n}`, r.weights[at(n)], W[i], tol);
      near(`loading ${n}`, r.loadings[at(n)], Lo[i], tol);
    });
    const path = (a: string, b: string) =>
      r.pathCoef[r.constructs.indexOf(a)][r.constructs.indexOf(b)];
    const B: [string, string, number][] = [
      ['CE', 'PQ', 0.58],
      ['CE', 'PV', 0.12],
      ['CE', 'CS', 0.03],
      ['PQ', 'PV', 0.65],
      ['PQ', 'CS', 0.68],
      ['PV', 'CS', 0.26],
      ['CS', 'CC', -0.41],
      ['CS', 'CL', 0.59],
      ['CC', 'CL', -0.09],
    ];
    for (const [a, b, v] of B) near(`path ${a} → ${b}`, path(a, b), v, tol);
    const R2: [string, number][] = [
      ['PQ', 0.34],
      ['PV', 0.53],
      ['CS', 0.82],
      ['CC', 0.16],
      ['CL', 0.4],
    ];
    for (const [k, v] of R2) near(`R² ${k}`, r.rSquared[r.constructs.indexOf(k)]!, v, tol);
    const g = r.gscaFit!;
    expect(g).toBeDefined();
    near('FIT', g.fit, 0.67, tol);
    near('AFIT', g.afit, 0.67, tol);
    near('FITM', g.fitm, 0.8, tol);
    near('FITS', g.fits, 0.38, tol);
    near('GFI', g.gfi, 0.99, tol);
    near('SRMR', g.srmr, 0.07, tol);
  }, 900_000);
});
