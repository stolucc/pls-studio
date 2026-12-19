// Brown (2015), Confirmatory Factor Analysis for Applied Research (2nd ed.), chapter 9: CFA of non-normal,
// continuous data by robust ML (MLM), one factor, five items, N = 870 (Table 9.4, NONML.DAT on the book's companion
// site). The data are kept as summary statistics (src/engine/__fixtures__/brown9/moments.json: the covariance matrix
// and the asymptotic covariance matrix Γ of its elements, which reproduce the raw-data results exactly).
// - Table 9.6, EQS 6.2 (METHODS = ML, ROBUST), the model with the x1–x3 error covariance: ML χ² = 25.883 and the
//   Satorra–Bentler χ² = 10.1364 on 4 df; loadings .703, 1.068, .918, .748 with ML SEs .035, .034, .042, .033 and
//   robust SEs .062, .044, .063, .055. EQS uses N − 1: the app's Wishart convention.
// - Table 9.7, Mplus 7.11: ML χ² = 25.913 (4 df) and 87.578 (5 df, without the error covariance), N·F: the app's
//   default convention; with "Scaled χ² as Mplus" (the trace at the sample moments) the Satorra–Bentler χ² 10.356 and
//   34.406, in both engines (without it, lavaan's 10.125 and 33.092: the trace at the model-implied moments).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estimateCb } from '../engine/cbsem';
import type { Dataset, ModelSpec } from '../engine/types';
import { cbScriptLavaan, estimateCbLavaan } from '../rengine/lavaan';
import { startTestRuntime, stopTestRuntime } from '../rengine/webrTestRuntime';
import { near, same } from '../validation/record';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const M = JSON.parse(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'brown9', 'moments.json'), 'utf8'),
) as { names: string[]; n: number; S: number[][]; nacov: number[][] };
const data: Dataset = { names: M.names, cols: [], moments: { S: M.S, n: M.n, nacov: M.nacov } };

const ITEMS = ['x1', 'x2', 'x3', 'x4', 'x5'];
const ONE_FACTOR: ModelSpec = {
  constructs: [{ name: 'F1', mode: 'A', type: 'factor', indicators: ITEMS }],
  paths: [],
};
const WITH_COV: ModelSpec = {
  ...ONE_FACTOR,
  covariances: [{ a: 'x1', b: 'x3', kind: 'indicator' }],
};

/** Half a unit in the last printed place. */
const printed = (decimals: number) => 0.5 * 10 ** -decimals;

describe('Brown (2015), Table 9.6: EQS 6.2, robust ML (N − 1, the Wishart convention)', () => {
  it('ML and Satorra–Bentler χ², loadings and their ML and robust SEs', async () => {
    const ml = await estimateCbLavaan(
      data,
      { ...WITH_COV, likelihood: 'wishart' },
      'casewise',
      'ML',
    );
    const mlm = await estimateCbLavaan(
      data,
      { ...WITH_COV, likelihood: 'wishart' },
      'casewise',
      'MLM',
    );
    expect(mlm.converged).toBe(true);
    near('ML χ²', mlm.fit.chisq, 25.883, printed(3));
    same('df', mlm.fit.df, 4);
    // (EQS prints 10.1364; lavaan's EQS convention gives 10.1366 on the same data: 5 significant digits)
    near('Satorra–Bentler χ²', mlm.fit.chisqScaled!, 10.1364, 0.0005);
    const loading = (r: typeof ml, item: string) =>
      r.estimates.find((e) => e.op === '=~' && e.lhs === 'F1' && e.rhs === item)!;
    const table: [string, number, number, number][] = [
      ['x2', 0.703, 0.035, 0.062],
      ['x3', 1.068, 0.034, 0.044],
      ['x4', 0.918, 0.042, 0.063],
      ['x5', 0.748, 0.033, 0.055],
    ];
    for (const [item, est, seMl, seRobust] of table) {
      near(`loading ${item}`, loading(mlm, item).est, est, printed(3));
      near(`ML SE ${item}`, loading(ml, item).se!, seMl, printed(3));
      near(`robust SE ${item}`, loading(mlm, item).se!, seRobust, printed(3));
    }
  }, 300_000);
});

describe('Brown (2015), Table 9.7: Mplus 7.11, ML χ² of the nested and comparison models (N·F)', () => {
  it('25.913 on 4 df with the error covariance, 87.578 on 5 df without', async () => {
    const with_ = await estimateCbLavaan(data, WITH_COV, 'casewise', 'ML');
    const without = await estimateCbLavaan(data, ONE_FACTOR, 'casewise', 'ML');
    near('χ² with the error covariance', with_.fit.chisq, 25.913, printed(3));
    same('df', with_.fit.df, 4);
    near('χ² without', without.fit.chisq, 87.578, printed(3));
    same('df without', without.fit.df, 5);
  }, 300_000);
});

describe('Brown (2015), Table 9.7: Mplus 7.11, the Satorra–Bentler χ² (“Scaled χ² as Mplus”)', () => {
  it('10.356 on 4 df and 34.406 on 5 df, in lavaan and the built-in engine; the script says so', async () => {
    for (const [spec, chisq, scaled] of [
      [WITH_COV, 25.913, 10.356],
      [ONE_FACTOR, 87.578, 34.406],
    ] as const) {
      const mplus = { ...spec, mimic: 'Mplus' as const };
      const r = await estimateCbLavaan(data, mplus, 'casewise', 'MLM');
      near('ML χ² (lavaan)', r.fit.chisq, chisq, printed(3));
      near('Satorra–Bentler χ² as Mplus (lavaan)', r.fit.chisqScaled!, scaled, printed(3));
      const b = estimateCb(data, mplus, 'casewise', 'MLM');
      near('Satorra–Bentler χ² as Mplus (built-in)', b.fit.chisqScaled!, scaled, printed(3));
    }
    const script = await cbScriptLavaan(data, { ...WITH_COV, mimic: 'Mplus' }, 'casewise', 'MLM');
    expect(script).toContain('h1.information = "unstructured"');
  }, 300_000);
});
