// The group comparison card's Henseler PLS-MGA p-values and group labels, against cSEM's testMGD on two simulated
// groups whose path differs (scripts/validation/mga_henseler.R). cSEM's Henseler P_value is a one-sided
// probability (equality rejected below alpha / 2 or above 1 - alpha / 2); the card reports the two-sided
// 2 min(p, 1 - p). The grouping column is coded 0/1 with category names (a recoded text column).
// Run with WEBR_TESTS=1 npx vitest run src/rengine/plsxGroups (PS_NATIVE_R=1: desktop R).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { Dataset, ModelSpec } from '../engine/types';
import { groupsR, groupsScriptR } from './plsx';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const ref = JSON.parse(
  readFileSync(
    join(__dirname, '..', 'engine', '__fixtures__', 'plsx', 'mga_henseler.json'),
    'utf8',
  ),
) as {
  data: { names: string[]; cols: number[][] };
  henseler: { oneSided: number; equal: boolean };
  chin: number;
};

const data: Dataset = {
  names: ref.data.names,
  cols: ref.data.cols.map((c) => Float64Array.from(c)),
  categories: { g: ['low', 'high'] },
};
const factor = (name: string, indicators: string[]) => ({
  name,
  type: 'factor' as const,
  mode: 'A' as const,
  indicators,
});
const spec: ModelSpec = {
  constructs: [factor('X', ['x1', 'x2', 'x3']), factor('Y', ['y1', 'y2', 'y3'])],
  paths: [{ from: 'X', to: 'Y' }],
};
const options = {
  scheme: 'path' as const,
  consistent: false,
  tolerance: 1e-7,
  maxIter: 300,
  missing: 'casewise' as const,
};
const groups = {
  group: 'g',
  approaches: ['Henseler' as const, 'Chin' as const],
  samples: 199,
  seed: 1,
};

it('Henseler: the two-sided p-value of cSEM’s decision; groups labelled from 0/1 codes', async () => {
  const r = await groupsR(data, spec, options, groups);
  // (codes 0 and 1 are the categories' sorted values: low and high, not NA)
  expect(r.groups.map((g) => [g.group, g.n])).toEqual([
    ['low', 200],
    ['high', 200],
  ]);
  const hen = r.mga.find((a) => a.approach === 'Henseler')!.comparisons![0];
  const p = hen.paths.find((x) => x.from === 'X' && x.to === 'Y')!.p;
  const twoSided = 2 * Math.min(ref.henseler.oneSided, 1 - ref.henseler.oneSided);
  expect(p).toBeCloseTo(twoSided, 10);
  // cSEM rejects equality at 5% exactly when the two-sided p is below .05
  expect(p < 0.05).toBe(!ref.henseler.equal);
  expect(hen.paths.every((x) => x.p >= 0 && x.p <= 1)).toBe(true);
  // the permutation test agrees that the groups differ
  const chin = r.mga.find((a) => a.approach === 'Chin')!.comparisons![0];
  expect(chin.paths.find((x) => x.from === 'X' && x.to === 'Y')!.p).toBeCloseTo(ref.chin, 10);
  // the exported script defines ps_labelled and computes the same two-sided p-values
  const script = await groupsScriptR(data, spec, options, groups);
  expect(script).toContain('ps_labelled <- function');
  expect(script).toContain(
    'henseler_p <- lapply(mga$Henseler$P_value$none, function(p) 2 * pmin(p, 1 - p))',
  );
}, 900_000);

it('data with one group left: refused in words, not cSEM’s "NAs are not allowed in subscripted assignments"', async () => {
  const g = data.names.indexOf('g');
  const keep = [...data.cols[g].keys()].filter((i) => data.cols[g][i] === data.cols[g][0]);
  const one: Dataset = {
    ...data,
    cols: data.cols.map((c) => Float64Array.from(keep, (i) => c[i])),
  };
  await expect(groupsR(one, spec, options, groups)).rejects.toThrow(
    'The grouping column has one group: the group comparison needs two or more.',
  );
}, 300_000);

// With mean replacement, a row without a group was mean-replaced before rows without a group were
// dropped, so its group code became a fractional "group" of its own. Rows without a group are now
// dropped first, under both conventions.
it('a row without a group is left out, not mean-replaced into a group of its own', async () => {
  const g = data.names.indexOf('g');
  const cols = data.cols.map((c, j) => {
    const copy = Float64Array.from(c);
    if (j === g) copy[0] = copy[1] = NaN;
    if (j === 0) copy[2] = NaN; // a missing indicator, replaced by a mean
    return copy;
  });
  const withGaps: Dataset = { ...data, cols };
  const n = data.cols[0].length;
  for (const convention of ['csem', 'smartpls'] as const) {
    const r = await groupsR(
      withGaps,
      spec,
      { ...options, missing: 'mean' },
      {
        ...groups,
        approaches: ['Chin'],
        samples: 20,
        convention,
      },
    );
    expect(r.groups.map((x) => x.group).sort(), convention).toEqual(['high', 'low']);
    expect(
      r.groups.reduce((s, x) => s + x.n, 0),
      convention,
    ).toBe(n - 2);
  }
}, 900_000);
