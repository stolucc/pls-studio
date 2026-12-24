// Rosseel & Loh (2024), "A structural after measurement approach to structural equation modeling", Psychological
// Methods 29, 561–588, Appendix C: the five-factor model of Figure 2 on data simulated to match the population
// exactly (src/engine/__fixtures__/sam2024), through the Structural after measurement card (R ps_cb_sam), against
// the printed output: full SEM (lines 38–46), local SAM (lines 126–134) and global SAM (lines 140–148).
// Every printed estimate and standard error reproduces to the printed three decimals, except one: global SAM's
// standard error of M ~ X2, printed 0.177 by lavaan 0.6-9, is 0.176 in lavaan 0.7-3 (checked to 0.0015).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import { makeCovariancesExplicit, toSpec } from '../model/project';
import { parseLavaanSyntax } from '../model/syntax';
import { cite, near } from '../validation/record';
import { samR, type SamResult } from './cbExtras';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime, 300_000);
afterAll(stopTestRuntime);

const data = parseCsv(
  readFileSync(join(__dirname, '..', 'engine', '__fixtures__', 'sam2024', 'appendixC.csv'), 'utf8'),
).dataset;

const MODEL = [
  'Y =~ y1 + y2 + y3 + y4',
  'M =~ m1 + m2 + m3 + m4',
  'X1 =~ x1 + x2 + x3 + x4',
  'X2 =~ x5 + x6 + x7 + x8',
  'X3 =~ x9 + x10 + x11 + x12',
  'Y ~ X3 + M + Age',
  'M ~ X1 + X2',
].join('\n');

type Method = 'sem' | 'local' | 'global';
// [from, to, method, est, se] as printed in Appendix C
const PRINTED: [string, string, Method, number, number][] = [
  ['X3', 'Y', 'sem', 0.25, 0.108],
  ['M', 'Y', 'sem', 0.4, 0.079],
  ['Age', 'Y', 'sem', -0.1, 0.083],
  ['X1', 'M', 'sem', -0.3, 0.133],
  ['X2', 'M', 'sem', 1.1, 0.165],
  ['X3', 'Y', 'local', 0.25, 0.109],
  ['M', 'Y', 'local', 0.4, 0.08],
  ['Age', 'Y', 'local', -0.1, 0.083],
  ['X1', 'M', 'local', -0.3, 0.133],
  ['X2', 'M', 'local', 1.1, 0.176],
  ['X3', 'Y', 'global', 0.25, 0.109],
  ['M', 'Y', 'global', 0.4, 0.08],
  ['Age', 'Y', 'global', -0.1, 0.083],
  ['X1', 'M', 'global', -0.3, 0.133],
  ['X2', 'M', 'global', 1.1, 0.177],
];

describe('Rosseel & Loh (2024), Appendix C: full SEM, local and global SAM', () => {
  it('reproduces the printed regressions and their standard errors', async () => {
    cite({
      label:
        'Rosseel, Y., & Loh, W. W. (2024). A structural after measurement approach to structural equation modeling. Psychological Methods, 29, 561–588, Appendix C (lines 38–46, 126–134, 140–148)',
      url: 'https://doi.org/10.1037/met0000503',
    });
    const spec = toSpec(makeCovariancesExplicit(parseLavaanSyntax(MODEL).model));
    const r: SamResult = await samR({
      data,
      spec,
      missing: 'casewise',
      estimator: 'ML',
      interaction: 'product',
    });
    expect(r.n).toBe(200);
    for (const [from, to, method, est, se] of PRINTED) {
      const p = r.paths.find((x) => x.from === from && x.to === to);
      if (!p) throw new Error(`no path ${from} → ${to}`);
      near(`${from} → ${to}, ${method}: estimate`, p[method].est!, est, 5e-4);
      // (global SAM's SE of M ~ X2: 0.177 in lavaan 0.6-9, 0.176 now)
      const tol = method === 'global' && from === 'X2' ? 1.5e-3 : 5e-4;
      near(`${from} → ${to}, ${method}: standard error`, p[method].se!, se, tol);
    }
  }, 600_000);

  // An observed predictor (Age) enters the factor-score regressions as it is: against lm() on lavPredict() scores of
  // the measurement model and sam(sam.method = "cfsr") in desktop lavaan 0.7-3 (the paper prints none of these).
  it('an observed predictor in the factor-score regressions equals lm() on the scores in desktop lavaan', async () => {
    const spec = toSpec(makeCovariancesExplicit(parseLavaanSyntax(MODEL).model));
    const r: SamResult = await samR({
      data,
      spec,
      missing: 'casewise',
      estimator: 'ML',
      interaction: 'product',
    });
    const age = r.paths.find((x) => x.from === 'Age' && x.to === 'Y')!;
    for (const [method, est, se] of [
      ['regression', -0.072184504, 0.060771103],
      ['bartlett', -0.1, 0.084024037],
      ['skrondalLaake', -0.093646908, 0.078839994],
    ] as const) {
      near(`Age → Y, ${method}: estimate`, age[method].est!, est, 1e-6);
      near(`Age → Y, ${method}: standard error`, age[method].se!, se, 1e-6);
    }
    near('Age → Y, cfsr: estimate', age.cfsr.est!, -0.1, 5e-4);
  }, 600_000);
});
