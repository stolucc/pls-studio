// Stapleton (2013), "Multilevel structural equation modeling with complex sample data", in Hancock & Mueller (eds.),
// Structural Equation Modeling: A Second Course (2nd ed.), ch. 13, pp. 529 and 534: the pooled within-school
// covariance matrix of TV watching and three tests (Table 13.3; N = 1,410 students in G = 100 schools), fitted "as if
// it was a single-level covariance matrix" with N − G = 1,310 cases: χ² = 1.562 on 2 df, the latent ability regressed
// on TV −2.568 (SE .180), standardised −.476. The app's pooled-within convention (Muthén 1994): the Wishart likelihood
// with N − G degrees of freedom, the real N displayed. The groups' own matrices are not printed, so each of the 100
// groups is given the pooled matrix (their pooled matrix is then Table 13.3 itself) and sizes summing to 1,410.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import type { Dataset, ModelSpec } from '../engine/types';
import { estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

// Table 13.3: TV, TEST1, TEST2, TEST3
const S_PW = [
  [1.052, -2.657, -2.721, -2.983],
  [-2.657, 65.197, 32.319, 31.968],
  [-2.721, 32.319, 70.517, 33.42],
  [-2.983, 31.968, 33.42, 70.785],
];
// 100 schools, 1,410 students (10 of 15, 90 of 14)
const groups = Array.from({ length: 100 }, (_, g) => ({
  label: `school ${g + 1}`,
  S: S_PW,
  n: g < 10 ? 15 : 14,
}));
const data: Dataset = {
  names: ['TV', 'TEST1', 'TEST2', 'TEST3'],
  cols: [],
  moments: { S: S_PW, n: 1410, groups },
};
const spec: ModelSpec = {
  constructs: [
    { name: 'Ability', mode: 'A', type: 'factor', indicators: ['TEST1', 'TEST2', 'TEST3'] },
    { name: 'TV', mode: 'A', type: 'factor', indicators: ['TV'], covariate: true },
  ],
  paths: [{ from: 'TV', to: 'Ability' }],
};

/** Half a unit in the last printed place. */
const printed = (decimals: number) => 0.5 * 10 ** -decimals;

describe('Stapleton (2013), Hancock & Mueller ch. 13: pooled within-school analysis', () => {
  it.each(['lavaan', 'built-in'] as const)(
    '%s: χ² 1.562 (2 df), TV → ability −2.568 (SE .180, standardised −.476), N shown as 1,410',
    async (engine) => {
      expect(groups.reduce((a, g) => a + g.n, 0)).toBe(1410);
      const r =
        engine === 'lavaan'
          ? await estimateCbLavaan(data, spec, 'casewise', 'ML')
          : estimateCb(data, spec, 'casewise', 'ML');
      near('χ²', r.fit.chisq, 1.562, printed(3));
      same('df', r.fit.df, 2);
      const b = r.estimates.find((e) => e.op === '~' && e.lhs === 'Ability' && e.rhs === 'TV')!;
      near('TV → ability', b.est, -2.568, printed(3));
      near('SE', b.se!, 0.18, printed(3));
      near('standardised', b.std, -0.476, printed(3));
      same('N shown', r.n, 1410);
      expect((r.notes ?? []).join(' ')).toContain('N − G = 1310');
    },
    300_000,
  );
});
