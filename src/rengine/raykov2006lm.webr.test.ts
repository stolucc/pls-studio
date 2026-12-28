// Raykov, T., & Marcoulides, G. A. (2006). A First Course in Structural Equation Modeling (2nd ed.). Lawrence
// Erlbaum. Chapter 4, the EQS confirmatory factor analysis of ability, motivation and aspiration (Table 4.1, N = 250):
// three factors with their variances fixed at 1, every loading free, the factor covariances free.
//
// EQS fits the Wishart likelihood (χ² on N − 1: 20.581 on 17 df) and prints the univariate Lagrange multiplier
// statistics for the fixed loadings, largest first, with the parameter change and the standardised change, and the
// p value of each referred to χ² on the model's df (Hancock, 1999). EQS's LM statistics are on N − 1 as well:
// lavaan's modification indices × (N − 1)/N give all sixteen to the printed three decimals. lavaan itself keeps its
// score tests on N under likelihood = "wishart" (while its χ² and Wald tests move to N − 1), so the card scales them.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/raykov2006lm (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { near, same } from '../validation/record';
import type { CbCall } from './cbExtras';
import { lmWaldR } from './search';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const NAMES = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8'];
// Table 4.1, lower triangle
const LOWER = [
  [0.45],
  [0.32, 0.56],
  [0.27, 0.32, 0.45],
  [0.17, 0.2, 0.19, 0.55],
  [0.2, 0.21, 0.18, 0.3, 0.66],
  [0.19, 0.25, 0.2, 0.3, 0.36, 0.61],
  [0.08, 0.12, 0.09, 0.23, 0.27, 0.22, 0.58],
  [0.11, 0.1, 0.07, 0.21, 0.25, 0.27, 0.39, 0.62],
];
const S = NAMES.map((_, i) => NAMES.map((_, j) => (i >= j ? LOWER[i][j] : LOWER[j][i])));
const data: Dataset = { names: NAMES, cols: [], moments: { S, n: 250 } };

const MODEL = [
  'F1 =~ NA*V1 + V2 + V3',
  'F2 =~ NA*V4 + V5 + V6',
  'F3 =~ NA*V7 + V8',
  'F1 ~~ 1*F1',
  'F2 ~~ 1*F2',
  'F3 ~~ 1*F3',
].join('\n');
const spec = (wishart: boolean): ModelSpec => ({
  ...toSpec(makeCovariancesExplicit(parseLavaanSyntax(MODEL).model)),
  ...(wishart ? { likelihood: 'wishart' as const } : {}),
});
const call = (wishart: boolean): CbCall => ({
  data,
  spec: spec(wishart),
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const REQUEST = {
  lm: { kinds: ['loadings' as const], maxCandidates: 60 },
  wald: { kinds: [] },
  alpha: 0.05,
};

// EQS's univariate LM table: variable, factor, χ², parameter change, standardised change
const PRINTED: [string, string, number, number, number][] = [
  ['V5', 'F1', 0.958, -0.069, -0.085],
  ['V6', 'F3', 0.515, -0.055, -0.071],
  ['V5', 'F3', 0.387, 0.049, 0.061],
  ['V3', 'F3', 0.324, -0.022, -0.033],
  ['V6', 'F1', 0.246, 0.034, 0.044],
  ['V4', 'F1', 0.244, 0.032, 0.043],
  ['V8', 'F2', 0.11, -0.057, -0.072],
  ['V7', 'F2', 0.11, 0.055, 0.072],
  ['V8', 'F1', 0.11, -0.018, -0.022],
  ['V7', 'F1', 0.11, 0.017, 0.022],
  ['V1', 'F3', 0.088, 0.011, 0.017],
  ['V2', 'F3', 0.067, 0.011, 0.015],
  ['V4', 'F3', 0.016, 0.009, 0.012],
  ['V3', 'F2', 0.011, -0.006, -0.008],
  ['V2', 'F2', 0.003, 0.003, 0.005],
  ['V1', 'F2', 0.002, 0.003, 0.004],
];

it('EQS’s univariate LM table on N − 1 with the Wishart likelihood: χ², Hancock p, parameter and standardised change', async () => {
  const r = await lmWaldR(call(true), REQUEST);
  expect(r.nMinus1).toBe(true);
  const uni = r.lm!.univariate;
  same('raykov2006 ch4: univariate LM rows', uni.length, PRINTED.length);
  for (const [v, f, x2, epc, sepc] of PRINTED) {
    const row = uni.find((u) => u.lavaan === `${f} =~ ${v}`);
    expect(row, `${f}=~${v}`).toBeDefined();
    near(`raykov2006 ch4: LM χ² ${v},${f}`, row!.chisq, x2, 0.0011);
    near(`raykov2006 ch4: parameter change ${v},${f}`, row!.epc ?? NaN, epc, 0.0011);
    near(`raykov2006 ch4: standardised change ${v},${f}`, row!.sepc ?? NaN, sepc, 0.0011);
    // referred to χ² on the model's 17 df, every one prints as 1.000
    near(`raykov2006 ch4: Hancock p ${v},${f}`, row!.hancockP, 1, 0.0005);
  }
  // largest first, as EQS orders them
  const x2s = uni.map((u) => u.chisq);
  expect([...x2s].sort((a, b) => b - a)).toEqual(x2s);
  // none significant at .05, so the multivariate (forward) test adds nothing
  same('raykov2006 ch4: LM steps', r.lm!.steps.length, 0);
}, 900_000);

it('with the normal likelihood the LM statistics stay on N (larger by N/(N − 1))', async () => {
  const [w, n] = [await lmWaldR(call(true), REQUEST), await lmWaldR(call(false), REQUEST)];
  expect(n.nMinus1).toBe(false);
  const top = (x: typeof w) => x.lm!.univariate.find((u) => u.lavaan === 'F1 =~ V5')!.chisq;
  near('raykov2006 ch4: LM on N / LM on N − 1', top(n) / top(w), 250 / 249, 1e-4); // (two separate fits: equal to the optimiser's tolerance)
}, 900_000);
