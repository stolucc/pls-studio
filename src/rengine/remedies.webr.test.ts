// The Troubleshoot tab's lavaan remedies (model/troubleshoot.ts): simple starting values and the BFGS optimiser
// reach lavaan (start = "simple", optim.method = "BFGS"), are in the R script, and on a model that converges either
// way leave the solution as it is; rescaling a variable of a covariance matrix (and its NACOV) changes no fit
// measure or standardised estimate; bounded estimation and the HC2 / HC3 corrections of MLR's standard errors equal
// lavaan run directly (scripts/validation/smallSample.R). Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset } from '../engine/types';
import { makeEmseExample } from '../examples/emse';
import { DEFAULT_SETTINGS, toSpec, type ModelState } from '../model/project';
import { rescaleMoments, swapRescaled } from '../model/troubleshoot';
import { rCall } from './bridge';
import { cbScriptLavaan, estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const C = (id: string, inds: string[]) => ({
  id,
  name: id,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
  x: 0,
  y: 0,
  side: 'left' as const,
});
const HS: ModelState = {
  constructs: [
    C('visual', ['x1', 'x2', 'x3']),
    C('textual', ['x4', 'x5', 'x6']),
    C('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
  moderations: [],
  correlations: [
    { id: 'k1', kind: 'construct', a: 'visual', b: 'textual' },
    { id: 'k2', kind: 'construct', a: 'visual', b: 'speed' },
    { id: 'k3', kind: 'construct', a: 'textual', b: 'speed' },
  ],
};

it('simple starting values and BFGS: passed to lavaan, written in the script, the same solution (Holzinger & Swineford)', async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
    'lavaan',
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
  const tried: ModelState = { ...HS, startValues: 'simple', optimizer: 'BFGS' };
  const plain = await estimateCbLavaan(data, toSpec(HS), 'casewise', 'ML');
  const remedied = await estimateCbLavaan(data, toSpec(tried), 'casewise', 'ML');
  expect(remedied.converged).toBe(true);
  expect(remedied.warnings).toEqual([]);
  // (lavaan's tutorial: χ² = 85.306 on 24 df, whichever start and optimiser)
  expect(remedied.fit.chisq).toBeCloseTo(85.306, 2);
  expect(remedied.fit.df).toBe(24);
  for (const e of plain.estimates) {
    const same = remedied.estimates.find(
      (x) => x.lhs === e.lhs && x.op === e.op && x.rhs === e.rhs,
    )!;
    expect(same.est, `${e.lhs} ${e.op} ${e.rhs}`).toBeCloseTo(e.est, 3);
  }
  const script = await cbScriptLavaan(data, toSpec(tried), 'casewise', 'ML');
  expect(script).toContain('start = "simple"');
  expect(script).toContain('optim.method = "BFGS"');
  expect(await cbScriptLavaan(data, toSpec(HS), 'casewise', 'ML')).not.toContain('optim.method');
}, 600_000);

it('rescaling a covariance-matrix dataset (Stol et al. 2022, MLM with NACOV): the same fit and standardised estimates', async () => {
  const e = makeEmseExample(DEFAULT_SETTINGS);
  const data = rescaleMoments(e.data, 'num_challenges_solved', 10, 'num_challenges_solved_div10');
  const model = swapRescaled(e.model, 'num_challenges_solved', 'num_challenges_solved_div10');
  const before = await estimateCbLavaan(
    e.data,
    toSpec(e.model),
    e.settings.missing,
    'MLM',
    'product',
  );
  const after = await estimateCbLavaan(data, toSpec(model), e.settings.missing, 'MLM', 'product');
  expect(after.converged).toBe(true);
  // (to the optimiser's precision: the rescaled problem reaches the same minimum by a slightly different path)
  expect(after.fit.chisq).toBeCloseTo(before.fit.chisq, 3);
  expect(after.fit.chisqScaled!).toBeCloseTo(before.fit.chisqScaled!, 3);
  expect(after.fit.cfi).toBeCloseTo(before.fit.cfi, 5);
  const rename = (x: string) => (x === 'num_challenges_solved' ? 'num_challenges_solved_div10' : x);
  for (const b of before.estimates) {
    const a = after.estimates.find(
      (x) => x.lhs === rename(b.lhs) && x.op === b.op && x.rhs === rename(b.rhs),
    )!;
    expect(a.std, `${b.lhs} ${b.op} ${b.rhs}`).toBeCloseTo(b.std, 3);
    expect(a.z ?? 0, `z of ${b.lhs} ${b.op} ${b.rhs}`).toBeCloseTo(b.z ?? 0, 2);
  }
}, 600_000);

it('small samples: bounded estimation and the HC2 / HC3 standard errors equal lavaan run directly (60 children, MLR)', async () => {
  const ref = JSON.parse(
    readFileSync(
      join(__dirname, '..', 'engine', '__fixtures__', 'smallsample', 'reference.json'),
      'utf8',
    ),
  );
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
    'lavaan',
  );
  const data: Dataset = {
    names: raw.names,
    cols: raw.cols.map((c) =>
      Float64Array.from(c.slice(0, ref.n), (v) => (typeof v === 'number' ? v : NaN)),
    ),
  };
  const model: ModelState = {
    ...HS,
    correlations: HS.correlations!.filter((k) => k.id === 'k1'),
    paths: [
      { id: 'p1', from: 'visual', to: 'speed' },
      { id: 'p2', from: 'textual', to: 'speed' },
    ],
  };
  const variants: [string, Partial<ModelState>][] = [
    ['plain', {}],
    ['bounded', { bounds: 'standard' }],
    ['hc2', { meatHc: 'HC2' }],
    ['hc3', { meatHc: 'HC3' }],
  ];
  for (const [k, extra] of variants) {
    const r = await estimateCbLavaan(data, toSpec({ ...model, ...extra }), 'casewise', 'MLR');
    expect(r.fit.chisq, `${k}: χ²`).toBeCloseTo(ref.chisq[k], 6);
    for (const w of ref.estimates[k] as {
      lhs: string;
      op: string;
      rhs: string;
      est: number;
      se: number;
    }[]) {
      const e = r.estimates.find((x) => x.lhs === w.lhs && x.op === w.op && x.rhs === w.rhs);
      expect(e, `${k}: ${w.lhs} ${w.op} ${w.rhs}`).toBeTruthy();
      expect(e!.est, `${k}: ${w.lhs} ${w.op} ${w.rhs}`).toBeCloseTo(w.est, 6);
      expect(e!.se!, `${k}: SE of ${w.lhs} ${w.op} ${w.rhs}`).toBeCloseTo(w.se, 6);
    }
  }
  const script = await cbScriptLavaan(
    data,
    toSpec({ ...model, bounds: 'standard', meatHc: 'HC3' }),
    'casewise',
    'MLR',
  );
  expect(script).toContain('bounds = "standard"');
  expect(script).toContain('information.meat.hc = "HC3"');
  // (the correction is MLR's: with ML it is refused, not silently ignored)
  await expect(
    estimateCbLavaan(data, toSpec({ ...model, meatHc: 'HC3' }), 'casewise', 'ML'),
  ).rejects.toThrow(/MLR/);
}, 600_000);
