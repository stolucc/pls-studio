// Kock (2015), "Common method bias in PLS-SEM: A full collinearity assessment approach": the full-collinearity VIFs
// of Table 4 for the paper's two simulated datasets (300 cases, without and with common method bias). The data are
// not published, but each VIF is 1 / (1 - R²) of a latent variable on the others, so it follows from the latent
// variables' correlations of Table 3. The test builds 300 cases with exactly those correlations and runs the common
// method bias card's full-collinearity test on them. Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { cholesky, invert, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import { cite, near } from '../validation/record';
import { cmbR } from './validity';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

/** n cases of the variables `names` whose sample correlation matrix is R exactly (seeded normals, whitened, coloured). */
function withCorrelations(names: string[], R: Mat, n: number, seed: number) {
  const p = names.length;
  const rnd = normalRng(seed);
  const X: Mat = Array.from({ length: n }, () => Array.from({ length: p }, () => rnd()));
  const mean = names.map((_, j) => X.reduce((s, r) => s + r[j], 0) / n);
  X.forEach((r) => r.forEach((_, j) => (r[j] -= mean[j])));
  const S0: Mat = names.map((_, a) =>
    names.map((_, b) => X.reduce((s, r) => s + r[a] * r[b], 0) / (n - 1)),
  );
  const L0i = invert(cholesky(S0)!);
  const L = cholesky(R)!;
  const Y = X.map((x) => {
    const w = L0i.map((row) => row.reduce((s, v, k) => s + v * x[k], 0));
    return L.map((row) => row.reduce((s, v, k) => s + v * w[k], 0));
  });
  return { names, cols: names.map((_, j) => Float64Array.from(Y, (r) => r[j])) };
}

const corr = (r12: number, r13: number, r23: number): Mat => [
  [1, r12, r13],
  [r12, 1, r23],
  [r13, r23, 1],
];

describe('Kock (2015): full-collinearity VIFs (Table 4) from the latent-variable correlations of Table 3', () => {
  beforeEach(() =>
    cite({
      label:
        'Kock, N. (2015). Common method bias in PLS-SEM: A full collinearity assessment approach. International Journal of e-Collaboration, 11(4), 1-10: Tables 3 and 4',
      url: 'https://dx.doi.org/10.4018/ijec.2015100101',
    }),
  );

  // Table 3's correlations have three decimals; the VIF of F3 with common method bias moves by 0.008 within that
  // rounding (3.728 from the printed correlations against the printed 3.720).
  const cases: [string, Mat, number[], number][] = [
    ['without common method bias', corr(0.447, 0.568, 0.54), [1.541, 1.472, 1.739], 0.005],
    ['with common method bias', corr(0.625, 0.785, 0.756), [2.619, 2.347, 3.72], 0.01],
  ];
  for (const [label, R, vif, tol] of cases) {
    it(`${label}: VIFs ${vif.join(', ')}`, async () => {
      const names = ['F1', 'F2', 'F3'];
      const r = await cmbR(withCorrelations(names, R, 300, 2015), {
        type: 'vif',
        vars: names,
        extraction: 'pca',
      });
      names.forEach((n, i) => {
        const row = r.rows!.find((x) => x.variable === n)!;
        near(`${label}: VIF ${n}`, row.vif, vif[i], tol);
      });
    }, 600_000);
  }
});
