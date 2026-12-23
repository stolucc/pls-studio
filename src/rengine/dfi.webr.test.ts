// Dynamic fit index cutoffs through the bridge (R/dfi.R, dynamic::DDDFI) on the Holzinger–Swineford CFA:
// MAD levels other than the package's own, given in any order, come back from the mildest to the most severe
// and are read as levels with the correctly specified model apart; sets the package fails on are refused first.
// Run with WEBR_TESTS=1 PS_NATIVE_R=1 (or npm run test:webr).

import { afterAll, beforeAll, expect, it } from 'vitest';
import { dfiLevels, dfiVerdicts } from '../analyses/dfi';
import type { Dataset, ModelSpec } from '../engine/types';
import { rCall } from './bridge';
import { cbCallRequest, type CbCall } from './cbExtras';
import { dfiR, type DfiArgs } from './dfi';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const F = (name: string, inds: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators: inds,
});
const spec: ModelSpec = {
  constructs: [
    F('visual', ['x1', 'x2', 'x3']),
    F('textual', ['x4', 'x5', 'x6']),
    F('speed', ['x7', 'x8', 'x9']),
  ],
  paths: [],
};
let hs: Dataset;
const call = (): CbCall => ({
  data: hs,
  spec,
  missing: 'casewise',
  estimator: 'ML',
  interaction: 'product',
});
const args = (mad: number[]): DfiArgs => ({
  fn: 'DDDFI',
  reps: 20,
  estimator: '',
  scale: 'normal',
  mad,
  rule: 'package',
});

beforeAll(async () => {
  const raw = await rCall<{ names: string[]; cols: (number | null)[][] }>(
    'ps_dataset',
    { package: 'lavaan', name: 'HolzingerSwineford1939', na: [] },
    'lavaan',
  );
  hs = {
    names: raw.names,
    cols: raw.cols.map((c) => Float64Array.from(c, (v) => (typeof v === 'number' ? v : NaN))),
  };
}, 900_000);

it('custom MAD levels: sorted mild to severe, labelled by their MAD, the correct model not taken for a level', async () => {
  const r = await dfiR(call(), args([0.04, 0.02]));
  const levels = dfiLevels(r.cutoffs);
  expect(levels.map((l) => [l.label, l.kind])).toEqual([
    ['Consistent (correct model)', 'true'],
    ['MAD 0.02', 'misspec'],
    ['MAD 0.04', 'misspec'],
  ]);
  for (const v of dfiVerdicts(r)) {
    expect(v.cutoffs.map((k) => k.label)).toEqual(['MAD 0.02', 'MAD 0.04']);
    expect(v.verdict).not.toMatch(/Misspecification/);
  }
}, 900_000);

it('refuses WLSMV inside continuous replications in words; lavaan 0.7 would stop in every one', async () => {
  await expect(dfiR(call(), { ...args([0.04, 0.07]), estimator: 'WLSMV' })).rejects.toThrow(
    /dynamic::DDDFI simulates continuous data, which lavaan fits by WLSMV only when told they are not ordinal/,
  );
}, 300_000);

it('refuses only some of the package’s own levels, which dynamic fails on', async () => {
  await expect(dfiR(call(), args([0.06, 0.05]))).rejects.toThrow(
    /cannot take only some of its own levels/,
  );
}, 900_000);

// The McNeish & Wolf (2023) rule is read off levels set against the correct model; the bridge sends it only for the
// functions that have them, and R refuses it for the others (and an unknown rule) itself.
it('refuses the McNeish & Wolf rule for functions without such levels, and an unknown rule', async () => {
  const send = (fn: string, rule: string) =>
    rCall(
      'ps_dfi',
      cbCallRequest(call(), { dfi: { fn, reps: 20, scale: 'normal', rule } }),
      'dynamic',
    );
  await expect(send('hier2', 'mw2023')).rejects.toThrow(/hier1HB and hier2 use that rule already/);
  await expect(send('cfaHB', 'lenient')).rejects.toThrow(/Invalid cutoff rule/);
}, 300_000);

// Kerckhoff's (1974) observed-variable path model: each outcome a single indicator without error (standardised
// loading 1). The card refuses it up front; called directly, R names the cause instead of dynamic's advice about
// missing decimals in a model statement.
it('a standardised loading of 1 (a path model of observed variables) is refused with its cause', async () => {
  const { makeKerckhoffExample } = await import('../examples/textbook');
  const { DEFAULT_SETTINGS, toSpec } = await import('../model/project');
  const ex = makeKerckhoffExample(DEFAULT_SETTINGS);
  const kcall: CbCall = {
    data: ex.data,
    spec: toSpec(ex.model),
    missing: 'mean',
    estimator: 'ML',
    interaction: 'product',
  } as CbCall;
  await expect(
    dfiR(kcall, {
      fn: 'cfaHB',
      reps: 10,
      estimator: '',
      scale: 'normal',
      mad: [],
    } as unknown as DfiArgs),
  ).rejects.toThrow('needs every standardised loading and factor correlation below 1');
}, 600_000);
