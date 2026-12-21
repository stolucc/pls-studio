// Brown (2015), Confirmatory Factor Analysis for Applied Research, 2nd ed., Tables 2.1 and 2.2: the one-factor
// exploratory factor analysis of four depression ratings by maximum likelihood, from the printed correlation matrix
// (N = 300), as SPSS (FACTOR /EXTRACTION ML) and Mplus (TYPE = EFA 1 1) print it. The EFA card takes a correlation
// or covariance matrix with its N; psych's ML extraction gives SPSS's numbers, lavaan's Mplus's. Run with
// npm run test:webr.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { DEFAULT_EFA, type EfaDesign } from '../model/efa';
import { efaR, efaScriptR } from '../rengine/efa';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const NAMES = ['O1', 'O2', 'O3', 'O4'];
const R = [
  [1, 0.7, 0.65, 0.62],
  [0.7, 1, 0.66, 0.63],
  [0.65, 0.66, 1, 0.6],
  [0.62, 0.63, 0.6, 1],
];
const DATA: Dataset = { names: NAMES, cols: [], moments: { S: R, n: 300 } };
const DESIGN: EfaDesign = {
  ...DEFAULT_EFA,
  vars: NAMES,
  criterion: 'fixed',
  nfactors: 1,
  rotation: 'none',
  parallel: 0,
};

it('SPSS: ML loadings, communalities, eigenvalues and the χ² test (Table 2.2)', async () => {
  const r = await efaR(DATA, { ...DESIGN, method: 'ml' }, 1);
  same('N', r.n, 300);
  const T = 0.000005 + 1e-9;
  [0.82822, 0.8409, 0.78766, 0.75228].forEach((x, i) =>
    near(`loading ${NAMES[i]}`, Math.abs(r.loadings[i][0]), x, T),
  );
  [0.68595, 0.70712, 0.6204, 0.56592].forEach((x, i) =>
    near(`communality ${NAMES[i]}`, r.communality[i], x, T),
  );
  [2.93118, 0.41039, 0.35924, 0.29919].forEach((x, i) =>
    near(`eigenvalue ${i + 1}`, r.eigenvalues[i], x, T),
  );
  near('SS loadings', r.ssLoadings[0], 2.57939, T);
  near('χ² (SPSS, Bartlett’s correction)', r.fit.chisq!, 0.2031, 0.00005 + 1e-9);
  same('df', r.fit.df!, 2);
  near('p', r.fit.p!, 0.9035, 0.00005 + 1e-9);
}, 300_000);

it('Mplus: ML by lavaan, χ² 0.206, CFI 1.000, TLI 1.009, SRMR .003, residual variances (Table 2.2)', async () => {
  const r = await efaR(DATA, { ...DESIGN, method: 'lavaan' }, 1);
  near('χ²', r.fit.chisq!, 0.206, 0.0005 + 1e-9);
  same('df', r.fit.df!, 2);
  near('p', r.fit.p!, 0.9023, 0.0005 + 1e-9);
  near('CFI', r.fit.cfi!, 1, 0.0005 + 1e-9);
  near('TLI', r.fit.tli!, 1.009, 0.0005 + 1e-9);
  near('SRMR', r.fit.srmr!, 0.003, 0.0005 + 1e-9);
  near('RMSEA', r.fit.rmsea!, 0, 0.0005 + 1e-9);
  [0.828, 0.841, 0.788, 0.752].forEach((x, i) =>
    near(`loading ${NAMES[i]}`, Math.abs(r.loadings[i][0]), x, 0.0005 + 1e-9),
  );
  [0.314, 0.293, 0.38, 0.434].forEach((x, i) =>
    near(`residual variance ${NAMES[i]}`, r.uniqueness[i], x, 0.0005 + 1e-9),
  );
}, 300_000);

it('parallel analysis and MAP from the matrix; the script embeds it; polychoric is refused', async () => {
  const r = await efaR(DATA, { ...DESIGN, method: 'ml', criterion: 'parallel', parallel: 20 }, 1);
  expect(r.k).toBe(1);
  expect(r.parallel?.observed.length).toBe(4);
  const script = await efaScriptR(DATA, { ...DESIGN, method: 'ml' }, 1);
  expect(script).toContain('S <- as.matrix(read.csv(text =');
  expect(script).toContain('R <- cov2cor(S)');
  await expect(
    efaR(DATA, { ...DESIGN, method: 'ml', correlation: 'polychoric' }, 1),
  ).rejects.toThrow(/item scores/);
}, 300_000);
