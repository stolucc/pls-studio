// REBUS-PLS (plspm) in webR against native plspm on plspm's own example
// (scripts/validation/rebus.R: ?it.reb, simdata with two simulated segments).
// Native plspm 0.5.1, webR plspm 0.6.0. Run with npm run test:webr.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { parseCsv } from '../engine/dataset';
import type { ModelSpec } from '../engine/types';
import { rebusR, rebusScriptR } from './segment';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const DIR = join(__dirname, '..', 'engine', '__fixtures__', 'rebus');
const ref = JSON.parse(readFileSync(join(DIR, 'reference.json'), 'utf8'));
const data = parseCsv(readFileSync(join(DIR, 'simdata.csv'), 'utf8')).dataset;
const mv = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `mv${a + i}`);
const spec: ModelSpec = {
  constructs: [
    { name: 'Price', type: 'factor', mode: 'A', indicators: mv(1, 5) },
    { name: 'Quality', type: 'factor', mode: 'A', indicators: mv(6, 10) },
    { name: 'Satisfaction', type: 'factor', mode: 'A', indicators: mv(11, 13) },
  ],
  paths: [
    { from: 'Price', to: 'Satisfaction' },
    { from: 'Quality', to: 'Satisfaction' },
  ],
};
const options = {
  scheme: 'centroid' as const,
  consistent: false,
  tolerance: 1e-6,
  maxIter: 100,
  missing: 'casewise' as const,
};

it('REBUS with 2 and 3 classes equals native plspm', async () => {
  const r = await rebusR(data, spec, options, {
    classes: [2, 3],
    stopCrit: 0.005,
    iterMax: 100,
    seed: 1,
  });
  expect(r.engine.package).toBe('plspm');
  expect(r.n).toBe(400);
  expect(r.globalGof).toBeCloseTo(ref.gof, 8);
  r.fusion.forEach((h, i) => expect(h).toBeCloseTo(ref.height[i], 6));
  for (const k of [2, 3]) {
    const m = r.models.find((x) => x.k === k)!,
      n = ref[`k${k}`];
    expect(m.gqi, `k = ${k}`).toBeCloseTo(n.gqi, 8);
    expect(m.sizes).toEqual(n.sizes);
    expect(m.segments).toEqual(n.segments);
    expect(m.gof.map((g) => +g.toFixed(8))).toEqual(n.gof.map((g: number) => +g.toFixed(8)));
    const p = m.paths.find((x) => x.from === 'Price')!;
    p.byClass.forEach((v, c) => expect(v).toBeCloseTo(n.paths[0][c], 8));
    expect(m.tests).toHaveLength((k * (k - 1)) / 2);
    expect(m.tests[0].gof.p).toBeGreaterThanOrEqual(0);
  }
  // The two simulated segments are recovered (as in plspm's example).
  expect(ref.k2.groupAgreement).toEqual([180, 20, 17, 183]);
  const script = await rebusScriptR(data, spec, options, {
    classes: [2],
    stopCrit: 0.005,
    iterMax: 100,
    seed: 1,
  });
  expect(script).toContain('it.reb(global, hc, nk = k');
  expect(script).toContain('path["Satisfaction", "Price"] <- 1');
}, 900_000);

it('refuses formative blocks and interactions', async () => {
  await expect(
    rebusR(
      data,
      {
        ...spec,
        constructs: spec.constructs.map((c, i) => (i === 0 ? { ...c, mode: 'B' as const } : c)),
      },
      options,
      { classes: [2], stopCrit: 0.005, iterMax: 100, seed: 1 },
    ),
  ).rejects.toThrow(/Mode A/);
}, 900_000);

// A number of classes that empties a class (here 4 to 6 classes on 40 cases) is reported with the Ward tree's
// class sizes, and the solutions that can be estimated still are, rather than one failure stopping the card.
it('REBUS reports the numbers of classes it cannot estimate and keeps the others', async () => {
  const small = { ...data, cols: data.cols.map((col) => col.slice(0, 40)) };
  const r = await rebusR(small, spec, options, {
    classes: [2, 3, 4, 5, 6],
    stopCrit: 0.005,
    iterMax: 100,
    seed: 1,
  });
  expect(r.models.map((m) => m.k)).toEqual([2, 3]);
  expect(r.failed.map((f) => f.k)).toEqual([4, 5, 6]);
  for (const f of r.failed) {
    expect(f.message.length).toBeGreaterThan(0);
    expect(f.wardSizes).toHaveLength(f.k);
    expect(f.wardSizes.reduce((a, b) => a + b, 0)).toBe(40);
  }
}, 900_000);

// plspm replaces fewer than 100 iterations, or a stop criterion above 10^-3, by its defaults with a warning in its
// own words; the settings now reach it as they would run, and the user is told.
it('REBUS: fewer than 100 iterations are raised to 100 and said so; a stop criterion above 10^-3 is refused', async () => {
  const input = { classes: [2], stopCrit: 0.005, iterMax: 100, seed: 1 };
  const r = await rebusR(data, spec, { ...options, maxIter: 50 }, input);
  expect(r.warnings).toContain(
    'plspm runs at least 100 iterations: the maximum of 50 was raised to 100 for REBUS-PLS.',
  );
  expect(r.warnings.join(' ')).not.toMatch(/Invalid 'maxiter'/);
  expect(r.globalGof).toBeCloseTo(ref.gof, 8);
  await expect(rebusR(data, spec, { ...options, tolerance: 1e-2 }, input)).rejects.toThrow(
    /stop criterion of 10\^-3 or smaller/,
  );
}, 900_000);
