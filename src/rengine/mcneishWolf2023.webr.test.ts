// McNeish & Wolf (2023), "Dynamic fit index cutoffs for one-factor models", Behavior Research Methods 55: the
// empirical example (Catalino & Boulton, 2021: one factor, six items, standardised loadings .67 .72 .63 .77 .66 .51,
// N = 240) and its DFI cutoffs (Table 1). The paper enters the published loadings in dynamic by hand; the card fits
// the model on the canvas, so the test builds 240 cases whose correlations are exactly those the loadings imply,
// on which the fitted standardised loadings are the published ones. The paper's rule (95/5, relaxed to 90/10,
// otherwise none) gives Table 1; dynamic 1.1's own rule (95% specificity fixed, sensitivity reported) gives the
// same Levels 2 and 3 and another Level 1 CFI, from the same simulations. Run with npm run test:webr.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { dfiVerdicts } from '../analyses/dfi';
import { cholesky, invert, type Mat } from '../engine/linalg';
import { normalRng } from '../engine/population';
import type { Dataset, ModelSpec } from '../engine/types';
import { cite, near } from '../validation/record';
import commonR from './R/common.R?raw';
import type { CbCall } from './cbExtras';
import { dfiR, type DfiArgs, type DfiResult } from './dfi';
import { callJson, withR } from './runtime';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const LOADINGS = [0.67, 0.72, 0.63, 0.77, 0.66, 0.51];
const ITEMS = LOADINGS.map((_, i) => `x${i + 1}`);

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

/** The one-factor model's implied correlations: λiλj off the diagonal. */
const implied: Mat = LOADINGS.map((a, i) => LOADINGS.map((b, j) => (i === j ? 1 : a * b)));

const spec: ModelSpec = {
  constructs: [{ name: 'F1', type: 'factor', mode: 'A', indicators: ITEMS }],
  paths: [],
};
const call = (): CbCall => ({
  data: withCorrelations(ITEMS, implied, 240, 2021),
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const args = (rule: DfiArgs['rule']): DfiArgs => ({
  fn: 'cfaOne',
  reps: 500,
  estimator: '',
  scale: 'normal',
  mad: [],
  rule,
});

const cell = (r: DfiResult, row: string, col: string) => {
  const t = r.cutoffs!;
  return t.cells[t.rows.indexOf(row)]?.[t.columns.indexOf(col)];
};

describe('McNeish & Wolf (2023): DFI cutoffs of the one-factor example (Table 1)', () => {
  beforeEach(() =>
    cite({
      label:
        'McNeish, D., & Wolf, M. G. (2023). Dynamic fit index cutoffs for one-factor models. Behavior Research Methods, 55, 1157-1174: Table 1',
      url: 'https://dx.doi.org/10.3758/s13428-022-01847-y',
    }),
  );

  // Table 1 prints two decimals: ±.005 of rounding (with a margin for floating point).
  const ROUNDED = 0.0051;
  const TABLE1: [number, '95/5' | '90/10', number, number, number][] = [
    [1, '90/10', 0.03, 0.06, 0.99],
    [2, '95/5', 0.04, 0.08, 0.97],
    [3, '95/5', 0.05, 0.13, 0.94],
  ];

  it('the paper’s rule: Level 1 relaxed to 90/10 (no 95/5 cutoff), Levels 2 and 3 at 95/5', async () => {
    const r = await dfiR(call(), args('mw2023'));
    expect(r.rule).toBe('mw2023');
    for (const [level, criterion, srmr, rmsea, cfi] of TABLE1) {
      const row = `Level ${level}: ${criterion}`;
      near(`Level ${level} SRMR`, Number(cell(r, row, 'SRMR')), srmr, ROUNDED);
      near(`Level ${level} RMSEA`, Number(cell(r, row, 'RMSEA')), rmsea, ROUNDED);
      near(`Level ${level} CFI`, Number(cell(r, row, 'CFI')), cfi, ROUNDED);
    }
    for (const ix of ['SRMR', 'RMSEA', 'CFI']) {
      expect(cell(r, 'Level 1: 95/5', ix)).toBe('NONE');
      expect(cell(r, 'Level 2: 90/10', ix)).toBe('--');
    }
    // The view reads each level's cutoff from the criterion that has one.
    const cfi = dfiVerdicts(r).find((v) => v.index === 'CFI')!;
    expect(cfi.cutoffs.map((k) => k.label)).toEqual([
      'Level 1 (90/10)',
      'Level 2 (95/5)',
      'Level 3 (95/5)',
    ]);
  }, 1_800_000);

  it('dynamic 1.1’s rule: Levels 2 and 3 as Table 1, Level 1 CFI the correct models’ 95% bound', async () => {
    const r = await dfiR(call(), args('package'));
    expect(r.rule).toBe('package');
    for (const [level, , srmr, rmsea, cfi] of TABLE1.slice(1)) {
      near(`Level ${level} SRMR`, Number(cell(r, `Level-${level}`, 'SRMR')), srmr, ROUNDED);
      near(`Level ${level} RMSEA`, Number(cell(r, `Level-${level}`, 'RMSEA')), rmsea, ROUNDED);
      near(`Level ${level} CFI`, Number(cell(r, `Level-${level}`, 'CFI')), cfi, ROUNDED);
    }
    // Level 1 does not separate at 95/5: the package keeps the 95% specificity bound (.98), not the paper's .99.
    expect(Math.round(Number(cell(r, 'Level-1', 'CFI')) * 100) / 100).toBe(0.98);
  }, 1_800_000);

  // The paper's own input: the loadings typed into dynamic by hand (manual = TRUE, n = 240). The package simulates
  // from the standardised loadings with its fixed seeds, so the fitted model gives the same table. (withR drives
  // webR, so the comparison is within webR.)
  it.skipIf(!!process.env.PS_NATIVE_R)(
    'the card on the fitted model equals dynamic::cfaOne on the published loadings typed in',
    async () => {
      const r = await dfiR(call(), args('package'));
      const manual = `F1 =~ ${LOADINGS.map((l, i) => `${l}*${ITEMS[i]}`).join(' + ')}`;
      const ref = (await withR(['jsonlite', 'lavaan', 'dynamic'], { common: commonR }, (webR) =>
        callJson(
          webR,
          `suppressPackageStartupMessages(library(dynamic))
        d <- cfaOne("${manual}", n = 240, manual = TRUE, reps = 500)
        m <- unclass(d$cutoffs)
        ps_json(list(rows = I(rownames(m)), cells = lapply(seq_len(nrow(m)), function(i) I(unname(m[i, ])))))`,
          null,
        ),
      )) as { rows: string[]; cells: string[][] };
      expect(r.cutoffs!.rows).toEqual(ref.rows);
      expect(r.cutoffs!.cells).toEqual(ref.cells.map((row) => row.map((c) => c ?? '')));
    },
    1_800_000,
  );
});
