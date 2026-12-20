// The two-level CFA card (MUML) in webR: Byrne's (2012) chapter 12 example loaded as the app loads it, the card set
// up from the example's options and run as the Run button runs it, and compared with the Mplus output Byrne prints
// (Tables 12.4 to 12.6). The saturated between level is checked against the within model fitted to the pooled
// within-cluster matrix alone (the between part then fits exactly, so the two χ² agree).
// Run with WEBR_TESTS=1 npx vitest run src/examples/cards/muml.

import { afterAll, beforeAll, expect, it } from 'vitest';
import { analysisType } from '../../analyses/registry';
import type { AnalysisCtx } from '../../analyses/types';
import { DEFAULT_SETTINGS } from '../../model/project';
import type { MumlEstimate, MumlResult } from '../../rengine/muml';
import { startTestRuntime, stopTestRuntime } from '../../rengine/webrTestRuntime';
import { against, cleanRun, example, near, same } from '../../validation/record';
import {
  exampleModel,
  examplePanels,
  exampleSettings,
  PACKAGE_EXAMPLES,
  panelPreset,
} from '../packages';
import { exampleTestData } from '../testData';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

async function run(id: string, preset: Record<string, unknown> = {}) {
  const e = PACKAGE_EXAMPLES.find((x) => x.id === id)!;
  const data = exampleTestData(e);
  if (!data)
    throw new Error(
      `${id}: the cached data are missing (node scripts/validation/fetch_example_data.mjs)`,
    );
  const ctx: AnalysisCtx = {
    data,
    info: null,
    settings: exampleSettings(DEFAULT_SETTINGS, e.settings),
    pls: null,
    projectName: e.title,
    model: exampleModel(e),
  };
  const [panel] = examplePanels(e);
  const t = analysisType(panel.kind)!;
  const options = t.parseOptions({ ...t.defaults(ctx), ...panelPreset(panel), ...preset })!;
  expect(t.blocked?.(options, ctx) ?? null, `${id}: the card is ready to run`).toBeNull();
  const r = (await t.run(options, ctx, () => {})) as MumlResult;
  cleanRun(r.warnings.length);
  expect(r.warnings, `${id} warned`).toEqual([]);
  return { e, r };
}

const find = (
  r: MumlResult,
  level: MumlEstimate['level'],
  kind: MumlEstimate['kind'],
  lhs: string,
  rhs = lhs,
) => {
  const x = r.estimates.find(
    (e) => e.level === level && e.kind === kind && e.lhs === lhs && e.rhs === rhs,
  );
  if (!x) throw new Error(`No ${level} ${kind} ${lhs} ${rhs}`);
  return x;
};

/** [lhs, rhs, estimate, SE (null: fixed), standardised (null: not printed)] */
type Printed = [string, string, number, number | null, number | null];

function check(
  r: MumlResult,
  level: MumlEstimate['level'],
  kind: MumlEstimate['kind'],
  rows: Printed[],
  slack: Record<string, number> = {},
) {
  for (const [lhs, rhs, est, se, std] of rows) {
    const x = find(r, level, kind, lhs, rhs);
    const what = `${level} ${kind} ${lhs}${rhs === lhs ? '' : ` ${rhs}`}`;
    near(`${what}: estimate`, x.est!, est, slack[rhs] ?? 0.0005);
    if (se === null) expect(x.se, `${what}: fixed`).toBeNull();
    else near(`${what}: SE`, x.se!, se, 0.0005);
    if (std !== null) near(`${what}: standardised`, x.std!, std, 0.0005);
  }
}

it('byrne-ch12-muml: Byrne’s two-level CFA of the Family Values Scale by MUML (Tables 12.4 to 12.6)', async () => {
  const id = 'byrne-ch12-muml';
  const e = PACKAGE_EXAMPLES.find((x) => x.id === id)!;
  example(id, { title: e.title, method: 'Measurement', packages: ['lavaan'], definition: e });
  const { r } = await run(id);
  against({
    label:
      'Byrne (2012), Structural Equation Modeling with Mplus, ch. 12, Tables 12.3 to 12.6: the Mplus output printed in the book',
    url: 'https://doi.org/10.4324/9780203807644',
    level: 'published',
  });
  // Table 12.3: 27 clusters, quasi-average cluster size 201.354
  same('clusters', r.clusters, 27);
  near('quasi-average cluster size', r.c, 201.354, 0.0005);
  same('cases', r.n, 5482);
  // Table 12.4
  const f = r.fit;
  near('χ²', f.chisq, 1245.684, 0.0005);
  same('df', f.df, 150);
  near('CFI', f.cfi, 0.94, 0.0005);
  near('TLI', f.tli, 0.928, 0.0005);
  near('RMSEA', f.rmsea, 0.037, 0.0005);
  near('RMSEA, lower limit', f.rmsea_lo, 0.035, 0.0005);
  near('RMSEA, upper limit', f.rmsea_hi, 0.038, 0.0005);
  near('P(RMSEA ≤ .05)', f.rmsea_close, 1, 0.0005);
  near('SRMR within', f.srmr_within, 0.036, 0.0005);
  near('SRMR between', f.srmr_between, 0.112, 0.0005);
  // Table 12.5: within (individual) level
  check(r, 'within', 'loading', [
    ['F1', 'FV1', 1, null, 0.684],
    ['F1', 'FV3', 0.957, 0.026, 0.58],
    ['F1', 'FV4', 0.808, 0.025, 0.511],
    ['F1', 'FV6', 1.009, 0.024, 0.687],
    ['F1', 'FV15', 0.901, 0.023, 0.634],
    ['F1', 'FV18', 0.96, 0.024, 0.664],
    ['F1', 'FV9', -0.234, 0.019, -0.232],
    ['F1', 'FV14', -0.13, 0.016, -0.141],
    ['F2', 'FV2', 1, null, 0.506],
    ['F2', 'FV5', 0.859, 0.031, 0.512],
    ['F2', 'FV8', 1.019, 0.038, 0.494],
    ['F2', 'FV9', 1.08, 0.044, 0.571],
    ['F2', 'FV10', 0.961, 0.035, 0.511],
    ['F2', 'FV11', 1.385, 0.044, 0.658],
    ['F2', 'FV12', 1.303, 0.042, 0.646],
    ['F2', 'FV14', 1.18, 0.042, 0.687],
  ]);
  check(r, 'within', 'covariance', [['F1', 'F2', 0.304, 0.014, 0.533]]);
  check(r, 'within', 'variance', [
    ['F1', 'F1', 1.067, 0.041, 1],
    ['F2', 'F2', 0.305, 0.017, 1],
  ]);
  check(r, 'within', 'residual', [
    ['FV1', 'FV1', 1.211, 0.029, 0.532],
    ['FV2', 'FV2', 0.884, 0.018, 0.744],
    ['FV3', 'FV3', 1.928, 0.042, 0.664],
    ['FV4', 'FV4', 1.974, 0.041, 0.739],
    ['FV5', 'FV5', 0.631, 0.013, 0.738],
    ['FV6', 'FV6', 1.214, 0.029, 0.528],
    ['FV8', 'FV8', 0.98, 0.02, 0.756],
    ['FV9', 'FV9', 0.83, 0.018, 0.761],
    ['FV10', 'FV10', 0.795, 0.017, 0.739],
    ['FV11', 'FV11', 0.767, 0.018, 0.568],
    ['FV12', 'FV12', 0.72, 0.017, 0.582],
    ['FV14', 'FV14', 0.55, 0.013, 0.612],
    ['FV15', 'FV15', 1.29, 0.029, 0.598],
    ['FV18', 'FV18', 1.248, 0.029, 0.559],
  ]);
  // Table 12.6: between (country) level; the standardised residual variances of FV10 to FV18 are not printed
  check(
    r,
    'between',
    'loading',
    [
      ['F1', 'FV1', 1, null, 0.98],
      ['F1', 'FV3', 0.864, 0.108, 0.858],
      ['F1', 'FV4', 0.983, 0.107, 0.891],
      ['F1', 'FV6', 0.907, 0.072, 0.949],
      ['F1', 'FV15', 0.927, 0.072, 0.951],
      ['F1', 'FV18', 1.092, 0.076, 0.963],
      ['F2', 'FV2', 1, null, 0.775],
      ['F2', 'FV5', 0.65, 0.141, 0.834],
      ['F2', 'FV8', 1.482, 0.318, 0.829],
      ['F2', 'FV9', 0.597, 0.162, 0.696],
      ['F2', 'FV10', 1.193, 0.266, 0.805],
      ['F2', 'FV11', 2.042, 0.424, 0.849],
      ['F2', 'FV12', 2.213, 0.402, 0.943],
      ['F2', 'FV14', 0.98, 0.192, 0.894],
    ],
    // (FV18 on F1 sits at its rounding boundary: 1.091500 in desktop R, 1.091485 in webR, printed 1.092: Mplus's
    // optimum just above 1.0915; tighter tolerances make nlminb stop short of convergence)
    { FV18: 0.00055 },
  );
  check(r, 'between', 'covariance', [['F1', 'F2', 0.331, 0.117, 0.816]]);
  check(r, 'between', 'variance', [
    ['F1', 'F1', 1.486, 0.425, 1],
    ['F2', 'F2', 0.11, 0.048, 1],
  ]);
  check(r, 'between', 'residual', [
    ['FV1', 'FV1', 0.063, 0.03, 0.04],
    ['FV2', 'FV2', 0.073, 0.022, 0.399],
    ['FV3', 'FV3', 0.396, 0.116, 0.263],
    ['FV4', 'FV4', 0.373, 0.111, 0.206],
    ['FV5', 'FV5', 0.02, 0.007, 0.305],
    ['FV6', 'FV6', 0.136, 0.045, 0.1],
    ['FV8', 'FV8', 0.11, 0.034, 0.313],
    ['FV9', 'FV9', 0.042, 0.013, 0.515],
    ['FV10', 'FV10', 0.085, 0.026, null],
    ['FV11', 'FV11', 0.178, 0.056, null],
    ['FV12', 'FV12', 0.067, 0.029, null],
    ['FV14', 'FV14', 0.027, 0.009, null],
    ['FV15', 'FV15', 0.136, 0.046, null],
    ['FV18', 'FV18', 0.137, 0.05, null],
  ]);
  // z: est / SE, as printed to the third decimal at most 0.004 away (Mplus's standard errors differ from these in
  // the fifth significant digit; Byrne's z are from Mplus's unrounded values)
  near('within FV3 on F1: z', find(r, 'within', 'loading', 'F1', 'FV3').z!, 36.372, 0.004);
  near('between FV3 on F1: z', find(r, 'between', 'loading', 'F1', 'FV3').z!, 7.996, 0.004);
  near('between covariance: z', find(r, 'between', 'covariance', 'F1', 'F2').z!, 2.837, 0.004);
}, 600_000);

it('byrne-ch12-muml, between level saturated: the within model’s own fit to the pooled within-cluster matrix', async () => {
  const { r } = await run('byrne-ch12-muml', { between: 'saturated' });
  // lavaan's cfa() of the within model on S_PW alone (N − G degrees of freedom, Wishart), desktop R:
  // χ² 1033.8760 on 74 df (scratchpad check; the between part then fits S_B exactly)
  near('χ²', r.fit.chisq, 1033.876, 0.0005);
  same('df', r.fit.df, 74);
  expect(r.fit.srmr_between).toBeLessThan(0.001);
  expect(r.estimates.filter((e) => e.level === 'between' && e.kind === 'loading')).toEqual([]);
}, 600_000);
