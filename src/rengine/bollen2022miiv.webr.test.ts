// Bollen, K. A., Fisher, Z. F., Giordano, M. L., Lilly, A. G., Luo, L., & Ye, A. (2022). An introduction to model
// implied instrumental variables using two stage least squares (MIIV-2SLS) in structural equation models (SEMs).
// Psychological Methods, 27(5), 752–772. https://dx.doi.org/10.1037/met0000297
//
// Their worked example: Reisenzein's (1986) helping model (N = 138; MIIVsem's reisenzein1986), four factors with
// three indicators each and an observed cause Z1. Table 3 prints the MIIV-2SLS estimates and standard errors to two
// decimals; Table 4 prints each overidentified equation's Sargan statistic to two decimals. The p-values in Table 4
// are Holm-adjusted over the 11 equations (unlabelled in the paper; the raw p of Z5's χ²(5) = 10.44 is .064, the
// text's ".51" is the adjusted one).
//
// The card's "N" divisor (lavaan's iv_mimic_ml) reproduces both tables; lavaan's default ("unbiased": residual
// variance over N − P) scales Sargan by (N − P) / N, so Z3's 12.08 becomes 11.91.
// Run with WEBR_TESTS=1 npx vitest run src/rengine/bollen2022miiv (add PS_NATIVE_R=1 for desktop R).

import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { near } from '../validation/record';
import { miivR } from './analyses';
import { ivR, type CbCall, type IvResult } from './cbExtras';
import { rCall } from './bridge';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const MODEL = [
  'L1 =~ Z2 + Z3 + Z4',
  'L2 =~ Z5 + Z6 + Z7',
  'L3 =~ Z8 + Z9 + Z10',
  'L4 =~ Z11 + Z12 + Z13',
  'L1 ~ Z1',
  'L2 ~ L1',
  'L3 ~ L1',
  'L4 ~ L2 + L3',
].join('\n');

// Table 3: MIIV-2SLS estimate and standard error
const TABLE3: [string, '=~' | '~', string, number, number][] = [
  ['L1', '=~', 'Z3', 1.05, 0.08],
  ['L1', '=~', 'Z4', 1.15, 0.09],
  ['L2', '=~', 'Z6', 0.72, 0.07],
  ['L2', '=~', 'Z7', 0.72, 0.06],
  ['L3', '=~', 'Z9', 0.9, 0.07],
  ['L3', '=~', 'Z10', 0.89, 0.07],
  ['L4', '=~', 'Z12', 1.1, 0.06],
  ['L4', '=~', 'Z13', 0.43, 0.03],
  ['L1', '~', 'Z1', 3.83, 0.32],
  ['L2', '~', 'L1', -0.72, 0.09],
  ['L3', '~', 'L1', 0.64, 0.08],
  ['L4', '~', 'L2', 0.43, 0.08],
  ['L4', '~', 'L3', -0.4, 0.09],
];

// Table 4: Sargan statistic and its Holm-adjusted p-value, by the equation's dependent indicator
const TABLE4: Record<string, [number, number]> = {
  Z3: [12.08, 1],
  Z4: [11.55, 1],
  Z6: [10.42, 1],
  Z7: [26.68, 0.03],
  Z9: [5.28, 1],
  Z10: [9.27, 1],
  Z12: [7.63, 1],
  Z13: [11.85, 1],
  Z5: [10.44, 0.51],
  Z8: [14.64, 0.12],
  Z11: [16.02, 0.12],
};

async function call(): Promise<CbCall> {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'MIIVsem', name: 'reisenzein1986', na: [] },
    'MIIVsem',
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
  return {
    data,
    spec: toSpec(parseLavaanSyntax(MODEL).model),
    missing: 'casewise',
    estimator: 'ML',
    interaction: 'product',
  };
}

const param = (r: IvResult, lhs: string, op: string, rhs: string) => {
  const p = r.parameters.find((x) => x.lhs === lhs && x.op === op && x.rhs === rhs);
  expect(p, `${lhs} ${op} ${rhs}`).toBeDefined();
  return p!;
};
const equation = (r: IvResult, dv: string) => {
  const e = r.equations.find((x) => x.dv === dv);
  expect(e, `equation of ${dv}`).toBeDefined();
  return e!;
};

it('the IV card reproduces Bollen et al.’s (2022) Tables 3 and 4 with the N divisor and Holm', async () => {
  const c = await call();
  const r = await ivR(c, { divisor: 'ml', sarganAdjust: 'holm' });
  expect(r.n).toBe(138);
  expect(r.divisor).toBe('ml');
  expect(r.sarganAdjust).toBe('holm');
  for (const [lhs, op, rhs, est, se] of TABLE3) {
    const p = param(r, lhs, op, rhs);
    near(`${lhs} ${op} ${rhs} est`, p.tsls.est!, est, 0.005);
    near(`${lhs} ${op} ${rhs} se`, p.tsls.se!, se, 0.005);
  }
  for (const [dv, [sargan, pAdj]] of Object.entries(TABLE4)) {
    const e = equation(r, dv);
    near(`Sargan ${dv}`, e.sargan!, sargan, 0.005);
    near(`Holm p ${dv}`, e.sarganPAdj!, pAdj, 0.005);
  }
  // the raw p behind the text's ".51"
  near('raw p Z5', equation(r, 'Z5').sarganP!, 0.0638, 0.0005);
}, 900_000);

it('with lavaan’s unbiased divisors Sargan is scaled by (N − P) / N and nothing is adjusted', async () => {
  const c = await call();
  const r = await ivR(c, { divisor: 'unbiased', sarganAdjust: 'none' });
  expect(r.divisor).toBe('unbiased');
  const z3 = equation(r, 'Z3');
  near('Sargan Z3 (unbiased)', z3.sargan!, 11.909, 0.001);
  expect(z3.sarganPAdj).toBeNull();
  // the estimates do not depend on the divisor
  near('L1 =~ Z3 est', param(r, 'L1', '=~', 'Z3').tsls.est!, 1.05, 0.005);
}, 900_000);

it('the MIIV-2SLS model estimator (MIIVsem) reproduces Table 3 and the Sargan statistics of Table 4', async () => {
  const c = await call();
  const r = await miivR(c.data, c.spec, 'casewise');
  for (const [lhs, op, rhs, est, se] of TABLE3) {
    const p = r.estimates.find((x) => x.lhs === lhs && x.op === op && x.rhs === rhs);
    expect(p, `${lhs} ${op} ${rhs}`).toBeDefined();
    near(`${lhs} ${op} ${rhs} est`, p!.est, est, 0.005);
    near(`${lhs} ${op} ${rhs} se`, p!.se, se, 0.005);
  }
  for (const [dv, [sargan]] of Object.entries(TABLE4)) {
    const e = r.equations.find((x) => x.dv === dv);
    expect(e, `equation of ${dv}`).toBeDefined();
    near(`Sargan ${dv}`, e!.sargan!, sargan, 0.005);
  }
}, 900_000);
