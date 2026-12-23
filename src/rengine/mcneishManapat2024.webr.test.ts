// McNeish & Manapat (2024), "Dynamic fit index cutoffs for hierarchical and second-order factor models", Structural
// Equation Modeling 31(1): the empirical example (Reynolds & Keith's 2017 WISC-V model: a general factor over five
// first-order factors, item 7 loading on Working Memory and directly on the general factor, a disturbance
// correlation between Fluid Reasoning and Visual Spatial; N = 2200) and its DFI cutoffs (Table 1). The authors had
// no raw data and typed the standardised estimates of the path diagram into dynamic (their OSF code,
// https://osf.io/m4c6z/); the card fits the model on the canvas, so the test builds 2200 cases whose correlations
// are exactly those the standardised estimates imply, on which lavaan's standardised solution is the published one.
// Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cholesky, invert, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import type { CbCall } from './cbExtras';
import { dfiR, type DfiArgs, type DfiResult } from './dfi';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ITEMS = Array.from({ length: 16 }, (_, i) => `Y${i + 1}`);
/** The first-order factors, their items and standardised loadings (Figure 2; OSF code). */
const FIRST: [string, string[], number[]][] = [
  ['F1', ['Y1', 'Y2', 'Y3'], [0.41, 0.81, 0.71]],
  ['F2', ['Y4', 'Y5', 'Y6', 'Y7'], [0.79, 0.64, 0.81, 0.22]],
  ['F3', ['Y8', 'Y9', 'Y10'], [0.53, 0.68, 0.66]],
  ['F4', ['Y11', 'Y12'], [0.79, 0.76]],
  ['F5', ['Y13', 'Y14', 'Y15', 'Y16'], [0.82, 0.71, 0.85, 0.81]],
];
/** The general factor's standardised loadings on F1..F5, its direct loading on Y7, the F3–F4 disturbance correlation. */
const G = [0.51, 0.83, 0.97, 0.83, 0.87];
const G_Y7 = 0.55;
const DISTURBANCE_34 = 0.77;

/** The items' correlations the standardised model implies. */
function impliedCorrelations(): Mat {
  // Factors G, F1..F5: unit variances, F_k = g_k G + ζ_k, the disturbances of F3 and F4 correlated.
  const psi = G.map((g) => 1 - g * g);
  const C: Mat = Array.from({ length: 6 }, () => Array<number>(6).fill(0));
  C[0][0] = 1;
  G.forEach((g, k) => {
    C[0][k + 1] = C[k + 1][0] = g;
    G.forEach((h, l) => (C[k + 1][l + 1] = k === l ? 1 : g * h));
  });
  C[3][4] = C[4][3] = G[2] * G[3] + DISTURBANCE_34 * Math.sqrt(psi[2] * psi[3]);
  const L: Mat = ITEMS.map(() => Array<number>(6).fill(0));
  FIRST.forEach(([, items, loads], k) =>
    items.forEach((it, i) => (L[ITEMS.indexOf(it)][k + 1] = loads[i])),
  );
  L[ITEMS.indexOf('Y7')][0] = G_Y7;
  const LC = L.map((row) => C.map((_, b) => row.reduce((s, v, a) => s + v * C[a][b], 0)));
  return ITEMS.map((_, i) =>
    ITEMS.map((_, j) => (i === j ? 1 : LC[i].reduce((s, v, a) => s + v * L[j][a], 0))),
  );
}

/** n cases whose sample correlation matrix is R exactly (seeded normals, whitened, coloured). */
function withCorrelations(names: string[], R: Mat, n: number, seed: number): Dataset {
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

const spec: ModelSpec = {
  constructs: [
    ...FIRST.map(([name, indicators]) => ({
      name,
      type: 'factor' as const,
      mode: 'A' as const,
      indicators,
    })),
    {
      name: 'G',
      type: 'factor',
      mode: 'A',
      indicators: [],
      components: FIRST.map(([n]) => n),
      directItems: ['Y7'],
    },
  ],
  paths: [],
  covariances: [{ kind: 'construct', a: 'F3', b: 'F4' }],
};
let data: Dataset;
const call = (): CbCall => ({
  data,
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const args = (fn: 'hier1HB' | 'hier2'): DfiArgs => ({
  fn,
  reps: 500,
  estimator: '',
  scale: 'normal',
  mad: [],
  rule: 'package',
});
const cell = (r: DfiResult, row: string, col: string) => {
  const t = r.cutoffs!;
  return t.cells[t.rows.indexOf(row)]?.[t.columns.indexOf(col)];
};

beforeAll(() => {
  data = withCorrelations(ITEMS, impliedCorrelations(), 2200, 2017);
});

describe('McNeish & Manapat (2024): DFI cutoffs of the hierarchical WISC-V model (Table 1)', () => {
  beforeEach(() =>
    cite({
      label:
        'McNeish, D., & Manapat, P. D. (2024). Dynamic fit index cutoffs for hierarchical and second-order factor models. Structural Equation Modeling, 31(1), 27-47: Table 1',
      url: 'https://dx.doi.org/10.1080/10705511.2023.2225132',
    }),
  );

  it('the model with item 7 loading directly on the general factor reproduces the published standardised estimates', async () => {
    const r = await estimateCbLavaan(data, spec, 'casewise', 'ML');
    const std = (lhs: string, op: string, rhs: string) =>
      r.estimates.find((e) => e.lhs === lhs && e.op === op && e.rhs === rhs)?.std;
    expect(std('G', '=~', 'Y7')).toBeCloseTo(G_Y7, 6);
    expect(std('F2', '=~', 'Y7')).toBeCloseTo(0.22, 6);
    G.forEach((g, k) => expect(std('G', '=~', `F${k + 1}`)).toBeCloseTo(g, 6));
    expect(std('F3', '~~', 'F4')).toBeCloseTo(DISTURBANCE_34, 6);
    expect(r.fit.chisq).toBeCloseTo(0, 6);
    expect(r.fit.df).toBe(97);
  }, 600_000);

  // dynamic's simulations of this model need 3 to 4 GB (desktop R, peak of gc()): more than R in the browser can use.
  // The cutoffs are checked in desktop R (PS_NATIVE_R); in the browser the card says where to run it.
  const native = !!process.env.PS_NATIVE_R;

  // The cutoffs are quantiles of 500 simulated replications (the package's fixed seeds, from the fitted model here
  // and from the typed-in estimates in the paper): within .002 of the printed three decimals. The cross-loading
  // magnitudes follow from the model by the paper's Equation 1 (two decimals printed).
  it.runIf(native)(
    'measurement misspecification (hier1HB): four levels and their cross-loading magnitudes',
    async () => {
      const r = await dfiR(call(), args('hier1HB'));
      const TABLE: [number, number, number, number, number][] = [
        [1, 0.032, 0.035, 0.984, 0.41],
        [2, 0.036, 0.045, 0.979, 0.49],
        [3, 0.038, 0.054, 0.974, 0.41],
        [4, 0.039, 0.066, 0.967, 0.34],
      ];
      for (const [level, srmr, rmsea, cfi, magnitude] of TABLE) {
        const row = `Level ${level}: 95/5`;
        near(`Level ${level} SRMR`, Number(cell(r, row, 'SRMR')), srmr, 0.002, {
          monteCarlo: true,
        });
        near(`Level ${level} RMSEA`, Number(cell(r, row, 'RMSEA')), rmsea, 0.002, {
          monteCarlo: true,
        });
        near(`Level ${level} CFI`, Number(cell(r, row, 'CFI')), cfi, 0.002, { monteCarlo: true });
        near(`Level ${level} cross-loading`, Number(cell(r, row, 'Magnitude')), magnitude, 0.005);
      }
      // The card against dynamic called as its help page shows, dynamic::hier1HB(fit, reps = 500), on lavaan's fit
      // of the model written by hand (G =~ F1 + ... + F5 + Y7; test = "standard") to data with the same
      // correlations, in desktop R (dynamic 1.1.0, lavaan 0.7): the same fit, so the same simulations and table.
      expect(r.cutoffs!.cells.map((row) => row.map((c) => c.trim()))).toEqual([
        ['.032', '.034', '.985', '.41'],
        ['--', '--', '--', ''],
        ['.036', '.045', '.978', '.486'],
        ['--', '--', '--', ''],
        ['.038', '.054', '.974', '.413'],
        ['--', '--', '--', ''],
        ['.039', '.066', '.968', '.34'],
        ['--', '--', '--', ''],
      ]);
    },
    1_800_000,
  );

  it.runIf(native)(
    'structural misspecification (hier2): two levels',
    async () => {
      const r = await dfiR(call(), args('hier2'));
      const TABLE: [number, number, number, number][] = [
        [1, 0.024, 0.023, 0.992],
        [2, 0.03, 0.033, 0.986],
      ];
      for (const [level, srmr, rmsea, cfi] of TABLE) {
        const row = `Level ${level}: 95/5`;
        near(`Level ${level} SRMR`, Number(cell(r, row, 'SRMR')), srmr, 0.002, {
          monteCarlo: true,
        });
        near(`Level ${level} RMSEA`, Number(cell(r, row, 'RMSEA')), rmsea, 0.002, {
          monteCarlo: true,
        });
        near(`Level ${level} CFI`, Number(cell(r, row, 'CFI')), cfi, 0.002, { monteCarlo: true });
      }
      // dynamic::hier2(fit, reps = 500) on the hand-written fit, desktop R.
      expect(r.cutoffs!.cells.map((row) => row.map((c) => c.trim()))).toEqual([
        ['.024', '.024', '.992'],
        ['--', '--', '--'],
        ['.03', '.032', '.986'],
        ['--', '--', '--'],
      ]);
    },
    1_800_000,
  );

  it.skipIf(native)(
    'in the browser, R runs out of memory and the message points to desktop R',
    async () => {
      await expect(dfiR(call(), args('hier2'))).rejects.toThrow(
        /R in the browser has run out of memory: it can use a few GB at most\. Run it in desktop R/,
      );
    },
    1_800_000,
  );
});
