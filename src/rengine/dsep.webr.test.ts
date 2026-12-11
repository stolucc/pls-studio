// The tests of implied independencies (R/partial.R, ps_dsep) on claims a test cannot be read from: x aliased in
// lm(y ~ x + given) (constant, or collinear with the conditioning variables) is refused by name, not replaced by
// the next coefficient's test. (The numbers against piecewiseSEM: src/examples/cards/dsep.webr.test.ts.)
// Run with WEBR_TESTS=1 PS_NATIVE_R=1 (or npm run test:webr).

import { afterAll, beforeAll, expect, it } from 'vitest';
import { dsepR } from './dsep';
import { startTestRuntime, stopTestRuntime } from './webrTestRuntime';

beforeAll(startTestRuntime);
afterAll(stopTestRuntime);

const n = 60;
const a = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7));
const c = a.map((v, i) => v + Math.cos(i * 2.3));
const d = c.map((v, i) => v + Math.sin(i * 0.9 + 1));
const data = {
  names: ['a', 'my k', 'c', 'd'],
  cols: [a, a.map(() => 1), c, d].map((v) => Float64Array.from(v)),
};

it('a claim whose x is constant is refused by name, not tested on another variable', async () => {
  await expect(
    dsepR(data, { variables: ['my k', 'c', 'd'], claims: [{ x: 'my k', y: 'd', given: ['c'] }] }),
  ).rejects.toThrow(/d _\|\|_ my k \| c cannot be tested: my k is constant or collinear/);
}, 900_000);

it('a testable claim reads x’s own row', async () => {
  const r = await dsepR(data, {
    variables: ['a', 'c', 'd'],
    claims: [{ x: 'a', y: 'd', given: ['c'] }],
  });
  // the partial correlation of d and a given c, from the t of a: r = t / sqrt(t² + df)
  const { t, df, r: pr } = r.claims[0];
  expect(df).toBe(n - 3);
  expect(pr).toBeCloseTo(t / Math.sqrt(t * t + df), 12);
}, 900_000);
