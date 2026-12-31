// Rindskopf, D. (1983), "Parameterizing inequality constraints on unique variances in linear structural models",
// Psychometrika 48(1), 73-83: the CB-SEM card's inequality constraints where they bind, on the paper's two hypothetical
// correlation matrices (N = 101). Rindskopf writes each unique variance as the square of a coefficient (so it cannot be
// negative), plus a fixed part for a lower bound, and fits the models by maximum likelihood with N − 1 (lavaan's
// likelihood = "wishart").
//
// Table 2: two factors with two indicators each, the error variances held at least .49, .64, .49 and .25 (reliabilities
// at most .51, .36, .51 and .75). Unconstrained, the matrix fits exactly (χ² 0 on 1 df) with error variances .36, .64,
// .51 and .19; constrained, all four bounds bind and χ² = .755. The table prints the third variable's fixed part as
// .714 (√.51), but the text gives its bound as .49 (√.49 = .700), and only .49 reproduces the printed loadings and χ²:
// a slip in the table.
//
// Table 3: one factor with three indicators and the error variances ordered, e1 ≥ e2 ≥ e3. Unconstrained they are
// .51, .5775 and .64, in the opposite order, so the constraints bind and make all three equal (.760² = .578), with
// χ² = .422 on 0 df. Rindskopf's squares keep the variances non-negative as well; without that (the card's
// "non-negative variances"), lavaan's constrained optimiser lets the last error variance run off to −1018, which the
// card reports.
// Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { toSpec, type Construct, type ModelState } from '../model/project';
import { cite, near } from '../validation/record';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const factor = (id: string, indicators: string[]): Construct => ({
  id,
  name: id,
  type: 'factor',
  mode: 'A',
  indicators,
  x: 0,
  y: 0,
  side: 'left',
  scaling: 'variance',
});
const errorLabel = (x: string, label: string) => ({
  id: `v-${x}`,
  kind: 'variance' as const,
  target: x,
  indicator: true,
  label,
});
const matrix = (names: string[], R: number[][]): Dataset => ({
  names,
  cols: [],
  moments: { S: R, n: 101 },
});

type Fit = Awaited<ReturnType<typeof estimateCbLavaan>>;
const loading = (r: Fit, f: string, x: string) =>
  r.estimates.find((e) => e.op === '=~' && e.lhs === f && e.rhs === x)!.est;
const variance = (r: Fit, x: string) =>
  r.estimates.find((e) => e.op === '~~' && e.lhs === x && e.rhs === x)!.est;

const CITATION = {
  label:
    'Rindskopf, D. (1983). Parameterizing inequality constraints on unique variances in linear structural models. Psychometrika, 48(1), 73–83: Tables 2 and 3 (hypothetical correlation matrices, N = 101)',
  url: 'https://dx.doi.org/10.1007/BF02314677',
};

// Printed to three decimals.
const D3 = 0.0006;

describe('Rindskopf (1983), Table 2: lower bounds on the error variances, all binding', () => {
  beforeEach(() => cite(CITATION));
  const v = ['x1', 'x2', 'x3', 'x4'];
  const data = matrix(v, [
    [1, 0.48, 0.28, 0.36],
    [0.48, 1, 0.21, 0.27],
    [0.28, 0.21, 1, 0.63],
    [0.36, 0.27, 0.63, 1],
  ]);
  const model = (inequalities?: string): ModelState => ({
    constructs: [factor('f1', ['x1', 'x2']), factor('f2', ['x3', 'x4'])],
    paths: [],
    moderations: [],
    correlations: [{ id: 'k', kind: 'construct', a: 'f1', b: 'f2' }],
    parameters: v.map((x, i) => errorLabel(x, `e${i + 1}`)),
    likelihood: 'wishart',
    ...(inequalities ? { inequalities } : {}),
  });

  it('unconstrained: the exact fit, error variances .36, .64, .51 and .19', async () => {
    const r = await estimateCbLavaan(data, toSpec(model()), 'casewise', 'ML');
    near('χ²', r.fit.chisq, 0, 1e-6);
    expect(r.fit.df).toBe(1);
    const lam = [
      loading(r, 'f1', 'x1'),
      loading(r, 'f1', 'x2'),
      loading(r, 'f2', 'x3'),
      loading(r, 'f2', 'x4'),
    ];
    [0.8, 0.6, 0.7, 0.9].forEach((want, i) => near(`γ loading x${i + 1}`, lam[i], want, D3));
    [0.36, 0.64, 0.51, 0.19].forEach((want, i) =>
      near(`error variance x${i + 1}`, variance(r, v[i]), want, D3),
    );
  }, 600_000);

  it('constrained: every bound binds; loadings, factor correlation and χ² = .755 as printed', async () => {
    const r = await estimateCbLavaan(
      data,
      toSpec(model('e1 > 0.49\ne2 > 0.64\ne3 > 0.49\ne4 > 0.25')),
      'casewise',
      'ML',
    );
    near('χ²', r.fit.chisq, 0.755, D3);
    const lam = [
      loading(r, 'f1', 'x1'),
      loading(r, 'f1', 'x2'),
      loading(r, 'f2', 'x3'),
      loading(r, 'f2', 'x4'),
    ];
    [0.73, 0.621, 0.72, 0.868].forEach((want, i) => near(`γ loading x${i + 1}`, lam[i], want, D3));
    const phi = r.estimates.find((e) => e.op === '~~' && e.lhs === 'f1' && e.rhs === 'f2')!.est;
    near('φ12, the factor correlation', phi, 0.535, D3);
    [0.49, 0.64, 0.49, 0.25].forEach((bound, i) =>
      near(`error variance x${i + 1} at its bound`, variance(r, v[i]), bound, 1e-4),
    );
  }, 600_000);
});

describe('Rindskopf (1983), Table 3: ordered error variances, binding', () => {
  beforeEach(() => cite(CITATION));
  const v = ['x1', 'x2', 'x3'];
  const data = matrix(v, [
    [1, 0.455, 0.42],
    [0.455, 1, 0.39],
    [0.42, 0.39, 1],
  ]);
  const model = (positiveVariances: boolean): ModelState => ({
    constructs: [factor('f', v)],
    paths: [],
    moderations: [],
    correlations: [],
    parameters: v.map((x, i) => errorLabel(x, `e${i + 1}`)),
    likelihood: 'wishart',
    inequalities: 'e1 > e2\ne2 > e3',
    ...(positiveVariances ? { positiveVariances: true } : {}),
  });

  it('with non-negative variances (Rindskopf’s squares): the three error variances equal, loadings and χ² = .422 as printed', async () => {
    const r = await estimateCbLavaan(data, toSpec(model(true)), 'casewise', 'ML');
    expect(r.fit.df).toBe(0);
    near('χ²', r.fit.chisq, 0.422, D3);
    [0.665, 0.651, 0.632].forEach((want, i) =>
      near(`γ loading x${i + 1}`, loading(r, 'f', v[i]), want, D3),
    );
    for (const x of v) near(`error variance ${x} (.760²)`, Math.sqrt(variance(r, x)), 0.76, D3);
  }, 600_000);

  it('without them, the ordering alone lets an error variance run off, and the card reports it', async () => {
    const r = await estimateCbLavaan(data, toSpec(model(false)), 'casewise', 'ML');
    expect(variance(r, 'x3')).toBeLessThan(0);
    expect(r.warnings.join(' ')).toMatch(/negative|run away/);
  }, 600_000);
});
