// Kline (2011), Principles and Practice of Structural Equation Modeling (3rd ed.), chapter 3: the pairwise-deletion
// covariances of the small incomplete data set of Table 3.3, printed in the answer to exercise 4 (p. 370).
// Run with npm run test:webr.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ModelSpec } from '../engine/types';
import { near } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const F = (name: string, inds: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
});

// Kline (2011), Principles and Practice of SEM (3rd ed.), Table 3.3 and exercise 4 of chapter 3 (answer p. 370):
// the pairwise-deletion covariances of X, Y and W with their pairwise N, and the matrix is not positive definite
// (the Y–W correlation, −10.667 / √(10 × 5.2) = −1.48, is out of bounds). Each variable is an error-free single
// indicator, so the factor (co)variances are the observed ones. lavaan’s pairwise ML rescales the pairwise
// (N − 1)-covariances by (N − 1)/N, N the 7 cases.
describe('Kline (2011), Table 3.3: pairwise covariances and the matrix that is not positive definite', () => {
  const kline = {
    names: ['X', 'Y', 'W'],
    cols: [
      Float64Array.from([42, 34, 22, NaN, 24, 16, 30]),
      Float64Array.from([8, 10, 12, 14, 16, NaN, NaN]),
      Float64Array.from([13, 12, NaN, 8, 7, 10, 10]),
    ],
  };
  const single = (vars: string[]): ModelSpec => ({
    constructs: vars.map((v) => ({ ...F(`f${v}`, [v]), fixedLoadings: { [v]: 1 } })),
    paths: [],
    covariances: vars.flatMap((a, i) =>
      vars.slice(i + 1).map((b) => ({ a: `f${a}`, b: `f${b}`, kind: 'construct' as const })),
    ),
  });
  const rescale = 7 / 6;
  it.each([
    ['X', 'Y', 86.4, 10.0, -26.333],
    ['X', 'W', 86.4, 5.2, 15.9],
  ] as const)(
    '%s and %s: the variances and covariance of the answer to exercise 4',
    async (a, b, va, vb, cov) => {
      const r = await estimateCbLavaan(kline, single([a, b]), 'pairwise', 'ML');
      const est = (lhs: string, rhs: string) =>
        r.estimates.find(
          (e) =>
            e.op === '~~' && ((e.lhs === lhs && e.rhs === rhs) || (e.lhs === rhs && e.rhs === lhs)),
        )!.est;
      near(`pairwise variance of ${a}`, est(`f${a}`, `f${a}`) * rescale, va, 5e-4);
      near(`pairwise variance of ${b}`, est(`f${b}`, `f${b}`) * rescale, vb, 5e-4);
      near(`pairwise covariance of ${a} and ${b}`, est(`f${a}`, `f${b}`) * rescale, cov, 5e-4);
    },
    900_000,
  );
  it('all three: refused, the pairwise covariance matrix is not positive definite', async () => {
    await expect(
      estimateCbLavaan(kline, single(['X', 'Y', 'W']), 'pairwise', 'ML'),
    ).rejects.toThrow(/not positive.definite/);
  }, 900_000);
});
