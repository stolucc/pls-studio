// Metamorphic tests of the R bridge (src/engine/metamorphic.test.ts does the built-in engines): change the input in
// a way whose effect is known and check the result follows.
// - Group codes are names: recoding the grouping column (1/2 → 20/10, so the order flips too) leaves every group's
//   estimates the same under its new name.
// - Sampling weights are relative: every weight doubled changes nothing, and integer weights estimate what the rows
//   repeated that many times estimate (lavaan's weighted likelihood; the standard errors differ by design).
// Run with npm run test:webr (native R: PS_NATIVE_R=1).

import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { rCall } from './bridge';
import type { CbResult } from '../engine/cbsem';
import { estimateCbLavaan } from './lavaan';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

let hs: Dataset;
beforeAll(async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
    'lavaan',
  );
  hs = { names: raw.names, cols: raw.cols.map((c) => Float64Array.from(c, (v) => v ?? NaN)) };
}, 300_000);

const factor = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const CFA: ModelSpec = {
  constructs: [
    factor('visual', ['x1', 'x2', 'x3']),
    factor('textual', ['x4', 'x5', 'x6']),
    factor('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
};

/** The data with one more column. */
const withColumn = (d: Dataset, name: string, values: Float64Array): Dataset => ({
  ...d,
  names: [...d.names, name],
  cols: [...d.cols, values],
});

const estimates = (r: CbResult) =>
  Object.fromEntries(r.estimates.map((e) => [`${e.lhs} ${e.op} ${e.rhs}`, e.est]));

it('recoding the grouping column renames the groups and changes nothing else', async () => {
  const school = hs.cols[hs.names.indexOf('school')];
  const a = withColumn(
    hs,
    'g',
    Float64Array.from(school, (v) => (v === 1 ? 1 : 2)),
  );
  const b = withColumn(
    hs,
    'g',
    Float64Array.from(school, (v) => (v === 1 ? 20 : 10)),
  );
  const spec: ModelSpec = { ...CFA, multigroup: { column: 'g', invariance: 'metric', free: [] } };
  const ra = await estimateCbLavaan(a, spec, 'casewise', 'ML');
  const rb = await estimateCbLavaan(b, spec, 'casewise', 'ML');
  expect(rb.fit.chisq).toBeCloseTo(ra.fit.chisq, 6);
  const rename: Record<string, string> = { '1': '20', '2': '10' };
  const ga = ra.groups!;
  const gb = rb.groups!;
  for (const [k, label] of ga.labels.entries()) {
    const j = gb.labels.indexOf(rename[label]);
    expect(j, `group ${label} as ${rename[label]}`).toBeGreaterThanOrEqual(0);
    const ea = estimates(ga.results[k]);
    const eb = estimates(gb.results[j]);
    for (const p of Object.keys(ea)) expect(eb[p], `${label}: ${p}`).toBeCloseTo(ea[p], 5);
  }
}, 600_000);

it('sampling weights are relative, and integer weights estimate what repeated rows estimate', async () => {
  const n = hs.cols[0].length;
  const k = Float64Array.from({ length: n }, (_, i) => 1 + (i % 3));
  const one = withColumn(
    hs,
    'w',
    Float64Array.from({ length: n }, () => 1),
  );
  const two = withColumn(
    hs,
    'w',
    Float64Array.from({ length: n }, () => 2),
  );
  const weighted = withColumn(hs, 'w', k);
  const rows = [...k.keys()].flatMap((i) => Array.from({ length: k[i] }, () => i));
  const repeated: Dataset = {
    ...hs,
    cols: hs.cols.map((c) => Float64Array.from(rows, (i) => c[i])),
  };
  const spec: ModelSpec = { ...CFA, weights: 'w' };
  const r1 = estimates(await estimateCbLavaan(one, spec, 'casewise', 'ML'));
  const r2 = estimates(await estimateCbLavaan(two, spec, 'casewise', 'ML'));
  const rw = estimates(await estimateCbLavaan(weighted, spec, 'casewise', 'ML'));
  const rr = estimates(await estimateCbLavaan(repeated, CFA, 'casewise', 'ML'));
  for (const p of Object.keys(r1)) {
    expect(r2[p], `doubled weights: ${p}`).toBeCloseTo(r1[p], 5);
    expect(rw[p], `weights 1–3 vs repeated rows: ${p}`).toBeCloseTo(rr[p], 4);
  }
}, 600_000);
